export interface AppInfo {
  name: string
  version: string
  platform: string
  cliPath?: string
  cliError?: string
}

export const APP_INFO_CHANNEL = 'app:get-info'

export interface AppBridge {
  getInfo: () => Promise<AppInfo>
  getCaptureStatus: () => Promise<CaptureStatus>
  getCaptureList: (query: CaptureListQuery) => Promise<CaptureList | null>
  getCaptureDetail: (revision: number, id: string) => Promise<CaptureDetail | null>
  getSocketMessage: (revision: number, connectionId: string, messageId: string) => Promise<{ body?: string } | null>
  clearCaptureHistory: (revision: number) => Promise<boolean>
  clearSocketMessages: (revision: number, connectionId: string) => Promise<boolean>
  startCapture: (options: CaptureStartOptions) => Promise<{ pid: number; devtoolsPort: number }>
  stopCapture: () => Promise<void>
  onCaptureStatus: (listener: (status: CaptureStatus) => void) => () => void
}

export interface CaptureStartOptions {
  cwd: string
  command: string
  args?: string[]
  shell?: boolean
  env?: Record<string, string | undefined>
  captureBodies: boolean
  devtoolsPort?: number
}

export interface CaptureRecord {
  id: string
  timestamp: string
  processId: number
  method: string
  url: string
  requestHeaders: Record<string, string>
  requestBody?: string
  status?: number
  responseHeaders?: Record<string, string>
  responseBody?: string
  durationMs: number
  error?: string
  source?: 'node' | 'chromium'
  resourceType?: CaptureResourceType
  webSocket?: {
    connectionId: string
    message?: WebSocketMessage
  }
}

export interface WebSocketMessage {
  direction: 'sent' | 'received'
  byteLength: number
  sequence: number
}

export type CaptureResourceType = 'fetch-xhr' | 'document' | 'css' | 'js' | 'font' | 'image' | 'media' | 'manifest' | 'socket' | 'other'

export interface CaptureStatus {
  revision: number
  running: boolean
  pid?: number
  devtoolsPort?: number
  cwd?: string
  command?: string
  captureBodies?: boolean
}

export interface CaptureListQuery {
  revision: number
  filter: string
  type: CaptureResourceType | 'all'
}

export type CaptureCounts = Record<CaptureResourceType | 'all', number>

export interface CaptureSummary {
  id: string
  source?: CaptureRecord['source']
  method: string
  resourceType: CaptureResourceType
  url: string
  status?: number
  durationMs: number
  hasError: boolean
  isWebSocket: boolean
}

export interface CaptureList {
  rows: CaptureSummary[]
  counts: CaptureCounts
}

export interface SocketMessageSummary extends WebSocketMessage {
  id: string
  timestamp: string
  preview?: string
}

export type CaptureDetail =
  | { kind: 'request'; record: CaptureRecord }
  | { kind: 'socket'; record: CaptureRecord; messages: SocketMessageSummary[] }

export const CAPTURE_START_CHANNEL = 'capture:start'
export const CAPTURE_STOP_CHANNEL = 'capture:stop'
export const CAPTURE_STATUS_CHANNEL = 'capture:status'
export const CAPTURE_STATUS_CHANGED_CHANNEL = 'capture:status-changed'
export const CAPTURE_CLEAR_HISTORY_CHANNEL = 'capture:clear-history'
export const CAPTURE_CLEAR_SOCKET_MESSAGES_CHANNEL = 'capture:clear-socket-messages'
export const CAPTURE_LIST_CHANNEL = 'capture:list'
export const CAPTURE_DETAIL_CHANNEL = 'capture:detail'
export const CAPTURE_SOCKET_MESSAGE_CHANNEL = 'capture:socket-message'
