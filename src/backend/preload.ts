import { contextBridge, ipcRenderer } from 'electron'
import { APP_INFO_CHANNEL, CAPTURE_CLEAR_HISTORY_CHANNEL, CAPTURE_CLEAR_SOCKET_MESSAGES_CHANNEL, CAPTURE_DETAIL_CHANNEL, CAPTURE_LIST_CHANNEL, CAPTURE_SOCKET_MESSAGE_CHANNEL, CAPTURE_START_CHANNEL, CAPTURE_STATUS_CHANNEL, CAPTURE_STATUS_CHANGED_CHANNEL, CAPTURE_STOP_CHANNEL, type AppBridge, type CaptureStatus } from '../shared/app-info'

const appBridge: AppBridge = {
  getInfo: () => ipcRenderer.invoke(APP_INFO_CHANNEL),
  getCaptureStatus: () => ipcRenderer.invoke(CAPTURE_STATUS_CHANNEL),
  getCaptureList: (query) => ipcRenderer.invoke(CAPTURE_LIST_CHANNEL, query),
  getCaptureDetail: (revision, id) => ipcRenderer.invoke(CAPTURE_DETAIL_CHANNEL, revision, id),
  getSocketMessage: (revision, connectionId, messageId) => ipcRenderer.invoke(CAPTURE_SOCKET_MESSAGE_CHANNEL, revision, connectionId, messageId),
  clearCaptureHistory: (revision) => ipcRenderer.invoke(CAPTURE_CLEAR_HISTORY_CHANNEL, revision),
  clearSocketMessages: (revision, connectionId) => ipcRenderer.invoke(CAPTURE_CLEAR_SOCKET_MESSAGES_CHANNEL, revision, connectionId),
  startCapture: (options) => ipcRenderer.invoke(CAPTURE_START_CHANNEL, options),
  stopCapture: () => ipcRenderer.invoke(CAPTURE_STOP_CHANNEL),
  onCaptureStatus: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, status: CaptureStatus) => listener(status)
    ipcRenderer.on(CAPTURE_STATUS_CHANGED_CHANNEL, handler)
    return () => ipcRenderer.removeListener(CAPTURE_STATUS_CHANGED_CHANNEL, handler)
  },
}

contextBridge.exposeInMainWorld('netTrace', appBridge)
