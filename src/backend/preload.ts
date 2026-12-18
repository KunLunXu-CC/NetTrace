import { contextBridge, ipcRenderer } from 'electron'
import { BACKEND_IPC_CHANNEL, type BackendMethod, type BackendRequest, type BackendResult } from '../shared/backend-api'
import { CAPTURE_STATUS_CHANGED_CHANNEL, type AppBridge, type CaptureStatus } from '../shared/app-info'

const invokeBackendApi = <Method extends BackendMethod>(request: BackendRequest<Method>) =>
  ipcRenderer.invoke(BACKEND_IPC_CHANNEL, request) as Promise<BackendResult<Method>>

const appBridge: AppBridge = {
  getInfo: () => invokeBackendApi({ method: 'app.getInfo', payload: null }),
  getCaptureStatus: () => invokeBackendApi({ method: 'capture.getStatus', payload: null }),
  getCaptureList: (query) => invokeBackendApi({ method: 'capture.list', payload: query }),
  getCaptureDetail: (revision, id) => invokeBackendApi({ method: 'capture.detail', payload: { revision, id } }),
  getSocketMessage: (revision, connectionId, messageId) => invokeBackendApi({
    method: 'capture.socketMessage', payload: { revision, connectionId, messageId },
  }),
  clearCaptureHistory: (revision) => invokeBackendApi({ method: 'capture.clearHistory', payload: { revision } }),
  clearSocketMessages: (revision, connectionId) => invokeBackendApi({
    method: 'capture.clearSocketMessages', payload: { revision, connectionId },
  }),
  startCapture: (options) => invokeBackendApi({ method: 'capture.start', payload: options }),
  stopCapture: () => invokeBackendApi({ method: 'capture.stop', payload: null }),
  onCaptureStatus: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, status: CaptureStatus) => listener(status)
    ipcRenderer.on(CAPTURE_STATUS_CHANGED_CHANNEL, handler)
    return () => ipcRenderer.removeListener(CAPTURE_STATUS_CHANGED_CHANNEL, handler)
  },
}

contextBridge.exposeInMainWorld('netTrace', appBridge)
