import { randomUUID } from 'node:crypto'
import type { CaptureRecord } from '../../shared/app-info'

interface DevToolsTarget {
  id: string
  type: string
  url: string
  webSocketDebuggerUrl?: string
}

interface CapturedRequestState {
  record: CaptureRecord
  startedAt: number
}

interface CdpMessage {
  id?: number
  method?: string
  params?: Record<string, unknown>
  result?: Record<string, unknown>
}

const MAX_BODY_BYTES = 5 * 1024 * 1024
const MAX_TOTAL_BUFFER_BYTES = 100 * 1024 * 1024

const sanitizeHeaders = (input: Record<string, unknown> | undefined): Record<string, string> => {
  const headers: Record<string, string> = {}
  for (const [key, raw] of Object.entries(input ?? {})) {
    const value = Array.isArray(raw) ? raw.join(', ') : String(raw)
    headers[key.toLowerCase()] = value
  }
  return headers
}

export class CdpCapture {
  private timer: ReturnType<typeof setInterval> | null = null
  private readonly sockets = new Map<string, WebSocket>()
  private readonly records = new Map<string, CapturedRequestState>()
  private readonly webSockets = new Map<string, { record: CaptureRecord; sequence: number }>()
  private readonly commands = new Map<string, Map<number, (result: Record<string, unknown>) => void>>()
  private readonly extraHeaders = new Map<string, Record<string, unknown>>()
  private readonly extraResponseHeaders = new Map<string, Record<string, unknown>>()
  private nextCommandId = 0

  constructor(
    private readonly onRecord: (record: CaptureRecord) => void,
    private readonly captureBodies: boolean,
    private readonly port = 9230,
  ) {}

  start = (): void => {
    if (this.timer) return
    void this.discoverTargets()
    this.timer = setInterval(() => void this.discoverTargets(), 1000)
    this.timer.unref?.()
  }

  stop = (): void => {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    for (const socket of this.sockets.values()) socket.close()
    this.sockets.clear()
    this.records.clear()
    this.webSockets.clear()
    this.commands.clear()
    this.extraHeaders.clear()
    this.extraResponseHeaders.clear()
  }

  private discoverTargets = async (): Promise<void> => {
    try {
      const response = await fetch(`http://127.0.0.1:${this.port}/json/list`, { signal: AbortSignal.timeout(800) })
      if (!response.ok) return
      const targets = (await response.json()) as DevToolsTarget[]
      if (!this.timer) return
      for (const target of targets) {
        if (target.type !== 'page' || !target.webSocketDebuggerUrl || this.sockets.has(target.id)) continue
        this.attachTarget(target)
      }
    } catch {
      // The optional DevTools endpoint may not be enabled for a launch command.
    }
  }

  private attachTarget = (target: DevToolsTarget): void => {
    const socket = new WebSocket(target.webSocketDebuggerUrl!)
    this.sockets.set(target.id, socket)
    socket.addEventListener('open', () => this.send(socket, 'Network.enable', {
      maxTotalBufferSize: MAX_TOTAL_BUFFER_BYTES,
      maxResourceBufferSize: MAX_BODY_BYTES,
      maxPostDataSize: MAX_BODY_BYTES,
    }))
    socket.addEventListener('message', (event) => {
      if (this.sockets.get(target.id) !== socket) return
      try {
        this.handleMessage(socket, JSON.parse(String(event.data)) as CdpMessage)
      } catch {
        // Ignore malformed DevTools messages.
      }
    })
    socket.addEventListener('close', () => {
      if (this.sockets.get(target.id) === socket) this.forgetTarget(target.id)
    })
    socket.addEventListener('error', () => {
      if (this.sockets.get(target.id) === socket) this.forgetTarget(target.id)
    })
  }

  private send = (socket: WebSocket, method: string, params?: Record<string, unknown>, callback?: (result: Record<string, unknown>) => void): void => {
    const id = ++this.nextCommandId
    if (callback) {
      const socketKey = this.socketKey(socket)
      let callbacks = this.commands.get(socketKey)
      if (!callbacks) {
        callbacks = new Map()
        this.commands.set(socketKey, callbacks)
      }
      callbacks.set(id, callback)
    }
    socket.send(JSON.stringify({ id, method, ...(params ? { params } : {}) }))
  }

  private socketKey = (socket: WebSocket): string => {
    for (const [targetId, targetSocket] of this.sockets) if (targetSocket === socket) return targetId
    return 'unknown'
  }

  private forgetTarget = (targetId: string): void => {
    this.sockets.delete(targetId)
    this.commands.delete(targetId)
    const prefix = `${targetId}:`
    for (const requestKey of this.records.keys()) if (requestKey.startsWith(prefix)) this.records.delete(requestKey)
    for (const requestKey of this.webSockets.keys()) if (requestKey.startsWith(prefix)) this.webSockets.delete(requestKey)
    for (const requestKey of this.extraHeaders.keys()) if (requestKey.startsWith(prefix)) this.extraHeaders.delete(requestKey)
    for (const requestKey of this.extraResponseHeaders.keys()) if (requestKey.startsWith(prefix)) this.extraResponseHeaders.delete(requestKey)
  }

  private handleMessage = (socket: WebSocket, message: CdpMessage): void => {
    if (message.id) {
      const callbacks = this.commands.get(this.socketKey(socket))
      const callback = callbacks?.get(message.id)
      callbacks?.delete(message.id)
      if (callback) callback(message.result ?? {})
      return
    }
    const params = message.params ?? {}
    const requestId = String(params.requestId ?? '')
    const requestKey = `${this.socketKey(socket)}:${requestId}`
    if (message.method === 'Network.webSocketCreated') {
      if (this.webSockets.has(requestKey) || typeof params.url !== 'string' || !params.url) return
      const connectionId = randomUUID()
      const record: CaptureRecord = {
        id: connectionId,
        timestamp: new Date().toISOString(),
        processId: 0,
        source: 'chromium',
        resourceType: 'socket',
        method: 'WS',
        url: params.url,
        requestHeaders: {},
        durationMs: 0,
        webSocket: { connectionId },
      }
      this.webSockets.set(requestKey, { record, sequence: 0 })
      this.onRecord({ ...record })
      return
    }
    if (message.method === 'Network.webSocketClosed') {
      this.webSockets.delete(requestKey)
      return
    }
    if (message.method === 'Network.webSocketFrameSent' || message.method === 'Network.webSocketFrameReceived') {
      const response = params.response as Record<string, unknown> | undefined
      const payload = response?.payloadData
      const connection = this.webSockets.get(requestKey)
      if (connection && typeof payload === 'string') {
        const direction = message.method.endsWith('Sent') ? 'sent' : 'received'
        // CDP encodes non-text frame payloads as Base64.
        const isText = Number(response?.opcode) === 1
        const sequence = ++connection.sequence
        const connectionId = connection.record.id
        const encoding = isText ? 'utf8' : 'base64'
        const byteLength = Buffer.byteLength(payload, encoding)
        const body = this.captureBodies && byteLength > MAX_BODY_BYTES
          ? Buffer.from(payload, encoding).subarray(0, MAX_BODY_BYTES).toString(encoding)
          : payload
        this.onRecord({
          ...connection.record,
          id: `${connectionId}-${sequence}`,
          timestamp: new Date().toISOString(),
          requestBody: this.captureBodies ? (isText ? body : `base64:${body}`) : undefined,
          webSocket: { connectionId, message: { direction, byteLength, sequence } },
        })
      }
      return
    }
    if (!requestId) return

    if (message.method === 'Network.requestWillBeSentExtraInfo') {
      const headers = params.headers as Record<string, unknown> | undefined
      if (headers) {
        const state = this.records.get(requestKey)
        if (state) state.record.requestHeaders = sanitizeHeaders(headers)
        else this.extraHeaders.set(requestKey, headers)
      }
      return
    }
    if (message.method === 'Network.responseReceivedExtraInfo') {
      const headers = params.headers as Record<string, unknown> | undefined
      if (headers) {
        const state = this.records.get(requestKey)
        if (state) state.record.responseHeaders = sanitizeHeaders(headers)
        else this.extraResponseHeaders.set(requestKey, headers)
      }
      return
    }

    if (message.method === 'Network.requestWillBeSent') {
      const request = params.request as Record<string, unknown>
      const headers = sanitizeHeaders((this.extraHeaders.get(requestKey) ?? request.headers) as Record<string, unknown>)
      this.extraHeaders.delete(requestKey)
      const url = String(request.url ?? '')
      const record: CaptureRecord = {
        id: `cdp-${requestKey}`,
        timestamp: new Date().toISOString(),
        processId: 0,
        source: 'chromium',
        resourceType: mapResourceType(String(params.type ?? 'Other')),
        method: String(request.method ?? 'GET'),
        url,
        requestHeaders: headers,
        requestBody: this.captureBodies && typeof request.postData === 'string' ? request.postData.slice(0, MAX_BODY_BYTES) : undefined,
        durationMs: 0,
      }
      this.records.set(requestKey, { record, startedAt: performance.now() })
      if (request.hasPostData === true && typeof request.postData !== 'string') {
        this.send(socket, 'Network.getRequestPostData', { requestId }, (result) => {
          if (typeof result.postData === 'string') record.requestBody = result.postData.slice(0, MAX_BODY_BYTES)
        })
      }
    } else if (message.method === 'Network.responseReceived') {
      const state = this.records.get(requestKey)
      if (!state) return
      const response = params.response as Record<string, unknown>
      state.record.status = Number(response.status)
      state.record.responseHeaders = sanitizeHeaders((this.extraResponseHeaders.get(requestKey) ?? response.headers) as Record<string, unknown>)
      this.extraResponseHeaders.delete(requestKey)
      state.record.url = String(response.url ?? state.record.url)
    } else if (message.method === 'Network.loadingFailed') {
      const state = this.records.get(requestKey)
      if (!state) return
      state.record.error = String(params.errorText ?? 'Network request failed')
      state.record.durationMs = Math.round(performance.now() - state.startedAt)
      this.records.delete(requestKey)
      this.onRecord(state.record)
    } else if (message.method === 'Network.loadingFinished') {
      const state = this.records.get(requestKey)
      if (!state) return
      state.record.durationMs = Math.round(performance.now() - state.startedAt)
      this.records.delete(requestKey)
      if (this.captureBodies) {
        const encodedDataLength = Number(params.encodedDataLength)
        this.send(socket, 'Network.getResponseBody', { requestId }, (result) => {
          const rawBody = String(result.body ?? '')
          state.record.responseBody = result.base64Encoded === true
            ? `base64:${rawBody}`
            : rawBody.slice(0, MAX_BODY_BYTES)
          if (Number.isFinite(encodedDataLength) && encodedDataLength > MAX_BODY_BYTES) state.record.responseBody += '\n[响应正文仅保留前 5 MB]'
          this.onRecord(state.record)
        })
      } else {
        this.onRecord(state.record)
      }
    }
  }
}

const mapResourceType = (type: string): NonNullable<CaptureRecord['resourceType']> => {
  const normalized = type.toLowerCase()
  if (normalized === 'document' || normalized === 'stylesheet' || normalized === 'script' || normalized === 'font' || normalized === 'image' || normalized === 'media' || normalized === 'manifest' || normalized === 'websocket' || normalized === 'eventsource') {
    const types = { document: 'document', stylesheet: 'css', script: 'js', font: 'font', image: 'image', media: 'media', manifest: 'manifest', websocket: 'socket', eventsource: 'socket' } as const
    return types[normalized]
  }
  if (normalized === 'xhr' || normalized === 'fetch' || normalized === 'preflight') return 'fetch-xhr'
  return 'other'
}
