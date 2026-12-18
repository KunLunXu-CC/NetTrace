import type {
  AppInfo,
  CaptureDetail,
  CaptureList,
  CaptureListQuery,
  CaptureStartOptions,
  CaptureStatus,
} from './app-info'

/** Typed request contract shared by the renderer bridge and backend API modules. */
export interface BackendMethods {
  'app.getInfo': { payload: null; result: AppInfo }
  'capture.getStatus': { payload: null; result: CaptureStatus }
  'capture.start': { payload: CaptureStartOptions; result: { pid: number; devtoolsPort: number } }
  'capture.stop': { payload: null; result: void }
  'capture.list': { payload: CaptureListQuery; result: CaptureList | null }
  'capture.detail': { payload: { revision: number; id: string }; result: CaptureDetail | null }
  'capture.socketMessage': {
    payload: { revision: number; connectionId: string; messageId: string }
    result: { body?: string } | null
  }
  'capture.clearHistory': { payload: { revision: number }; result: boolean }
  'capture.clearSocketMessages': {
    payload: { revision: number; connectionId: string }
    result: boolean
  }
}

export type BackendMethod = keyof BackendMethods
export type BackendRequest<Method extends BackendMethod = BackendMethod> = {
  [Name in Method]: { method: Name; payload: BackendMethods[Name]['payload'] }
}[Method]
export type BackendResult<Method extends BackendMethod> = BackendMethods[Method]['result']

export const BACKEND_IPC_CHANNEL = 'backend:invoke'
