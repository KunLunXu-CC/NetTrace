import type { CaptureCounts, CaptureDetail, CaptureList, CaptureListQuery, CaptureRecord, CaptureResourceType, CaptureSummary, SocketMessageSummary } from '../../shared/app-info'
import { CAPTURE_RESOURCE_TYPES, getCaptureResourceType } from '../../shared/capture-type'

const MAX_RECORDS_PER_TYPE = 2_000
const MAX_LIST_ROWS = 200
type StoredRecord = { record: CaptureRecord; order: number }

const emptyCounts = (): CaptureCounts => {
  const counts = { all: 0 } as CaptureCounts
  for (const type of CAPTURE_RESOURCE_TYPES) counts[type] = 0
  return counts
}

export class CaptureHistory {
  private readonly recordsByType = new Map<CaptureResourceType, StoredRecord[]>()
  private readonly countedConnections = new Set<string>()
  private counts = emptyCounts()
  private nextOrder = 0

  clear = (): void => {
    this.recordsByType.clear()
    this.countedConnections.clear()
    this.counts = emptyCounts()
    this.nextOrder = 0
  }

  clearSocketMessages = (connectionId: string): boolean => {
    const records = this.recordsByType.get('socket')
    if (!records) return false
    const connection = records.find(({ record }) => record.webSocket?.connectionId === connectionId)
    if (!connection) return false

    const retained = records.filter(({ record }) => {
      return record.webSocket?.connectionId !== connectionId || !record.webSocket.message
    })
    if (!retained.some(({ record }) => record.webSocket?.connectionId === connectionId)) {
      // Keep the connection visible if only its messages were still in the buffer.
      const { requestBody: _body, ...summary } = connection.record
      const index = retained.findIndex(({ order }) => order > connection.order)
      retained.splice(index < 0 ? retained.length : index, 0, {
        record: { ...summary, id: connectionId, webSocket: { connectionId } },
        order: connection.order,
      })
    }
    this.recordsByType.set('socket', retained)
    return true
  }

  add = (record: CaptureRecord): void => {
    const resourceType = getCaptureResourceType(record)
    const connectionId = record.webSocket?.connectionId
    if (!connectionId || !this.countedConnections.has(connectionId)) {
      this.counts.all += 1
      this.counts[resourceType] += 1
      if (connectionId) this.countedConnections.add(connectionId)
    }
    let records = this.recordsByType.get(resourceType)
    if (!records) {
      records = []
      this.recordsByType.set(resourceType, records)
    }
    records.push({ record: { ...record, resourceType }, order: this.nextOrder++ })
    if (records.length > MAX_RECORDS_PER_TYPE) records.shift()
  }

  list = ({ filter, type }: CaptureListQuery): CaptureList => {
    const search = filter.toLowerCase()
    const rows: { summary: CaptureSummary; order: number }[] = []
    for (const resourceType of type === 'all' ? CAPTURE_RESOURCE_TYPES : [type]) {
      const records = this.recordsByType.get(resourceType)
      if (!records) continue
      const matching = new Map<string, StoredRecord>()
      for (const entry of records) {
        const { record } = entry
        if (search && !`${record.method} ${record.url}`.toLowerCase().includes(search)) continue
        const id = record.webSocket?.connectionId ?? record.id
        const existing = matching.get(id)
        if (!existing) matching.set(id, entry)
        else if (!record.webSocket?.message) matching.set(id, { record, order: existing.order })
      }
      for (const [id, { record, order }] of [...matching].slice(-MAX_LIST_ROWS)) {
        rows.push({
          order,
          summary: {
            id,
            source: record.source,
            method: record.method,
            resourceType,
            url: record.url,
            status: record.status,
            durationMs: record.durationMs,
            hasError: Boolean(record.error),
            isWebSocket: Boolean(record.webSocket),
          },
        })
      }
    }
    return {
      rows: rows.sort((left, right) => right.order - left.order).slice(0, MAX_LIST_ROWS).map(({ summary }) => summary),
      counts: { ...this.counts },
    }
  }

  detail = (id: string): CaptureDetail | null => {
    for (const records of this.recordsByType.values()) {
      const entry = records.find(({ record }) => !record.webSocket && record.id === id)
      if (entry) return { kind: 'request', record: entry.record }
    }
    let connection: CaptureRecord | undefined
    const messages: SocketMessageSummary[] = []
    for (const { record } of this.recordsByType.get('socket') ?? []) {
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
    const entry = this.recordsByType.get('socket')?.find(({ record }) => {
      return record.id === messageId && record.webSocket?.connectionId === connectionId && record.webSocket.message
    })
    return entry ? { body: entry.record.requestBody } : null
  }
}
