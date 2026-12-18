import type { CaptureCounts, CaptureDetail, CaptureList, CaptureListQuery, CaptureRecord, CaptureResourceType, SocketMessageSummary } from '../../shared/app-info'
import { CAPTURE_RESOURCE_TYPES, getCaptureResourceType } from '../../shared/capture-type'

const MAX_RECORDS = 2_000
const MAX_VISIBLE_REQUESTS = 200
type StoredRecord = CaptureRecord & { resourceType: CaptureResourceType }
const emptyCounts = (): CaptureCounts => {
  const counts = { all: 0 } as CaptureCounts
  for (const type of CAPTURE_RESOURCE_TYPES) counts[type] = 0
  return counts
}

export class CaptureHistory {
  private readonly records: StoredRecord[] = []
  private counts = emptyCounts()

  clear = (): void => {
    this.records.length = 0
    this.counts = emptyCounts()
  }

  add = (record: CaptureRecord): void => {
    const resourceType = getCaptureResourceType(record)
    if (!record.webSocket?.message) {
      this.counts.all += 1
      this.counts[resourceType] += 1
    }
    this.records.push({ ...record, resourceType })
    if (this.records.length > MAX_RECORDS) this.records.shift()
  }

  list = ({ filter, type }: CaptureListQuery): CaptureList => {
    const search = filter.toLowerCase()
    const matching = new Map<string, StoredRecord>()
    for (const record of this.records) {
      if (type !== 'all' && type !== record.resourceType) continue
      if (search && !`${record.method} ${record.url}`.toLowerCase().includes(search)) continue
      const id = record.webSocket?.connectionId ?? record.id
      if (!matching.has(id) || !record.webSocket?.message) matching.set(id, record)
    }
    const rows = [...matching.entries()].slice(-MAX_VISIBLE_REQUESTS).reverse().map(([id, record]) => ({
      id,
      source: record.source,
      method: record.method,
      resourceType: record.resourceType,
      url: record.url,
      status: record.status,
      durationMs: record.durationMs,
      hasError: Boolean(record.error),
      isWebSocket: Boolean(record.webSocket),
    }))
    return { rows, counts: { ...this.counts } }
  }

  detail = (id: string): CaptureDetail | null => {
    let connection: CaptureRecord | undefined
    const messages: SocketMessageSummary[] = []
    for (const record of this.records) {
      if (!record.webSocket && record.id === id) return { kind: 'request', record }
      if (record.webSocket?.connectionId !== id) continue
      const message = record.webSocket.message
      if (!connection || !message) connection = record
      if (message) messages.push({ ...message, id: record.id, timestamp: record.timestamp, preview: record.requestBody?.slice(0, 240) })
    }
    if (!connection) return null
    const { requestBody: _body, ...summary } = connection
    return {
      kind: 'socket',
      record: { ...summary, id, webSocket: { connectionId: id } },
      messages: messages.sort((left, right) => left.sequence - right.sequence),
    }
  }

  socketMessage = (connectionId: string, messageId: string): { body?: string } | null => {
    const record = this.records.find((item) => item.id === messageId && item.webSocket?.connectionId === connectionId && item.webSocket.message)
    return record ? { body: record.requestBody } : null
  }
}
