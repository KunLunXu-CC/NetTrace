import { app, BrowserWindow, ipcMain, nativeImage } from 'electron'
import { join } from 'node:path'
import { CaptureManager } from './capture/capture-manager'
import { CaptureControlServer } from './capture/control-server'
import { APP_INFO_CHANNEL, CAPTURE_CLEAR_HISTORY_CHANNEL, CAPTURE_CLEAR_SOCKET_MESSAGES_CHANNEL, CAPTURE_DETAIL_CHANNEL, CAPTURE_LIST_CHANNEL, CAPTURE_SOCKET_MESSAGE_CHANNEL, CAPTURE_START_CHANNEL, CAPTURE_STATUS_CHANNEL, CAPTURE_STATUS_CHANGED_CHANNEL, CAPTURE_STOP_CHANNEL, type AppInfo, type CaptureListQuery, type CaptureStartOptions } from '../shared/app-info'

const currentDir = __dirname
app.setName('NetTrace')
const ownsInstanceLock = app.requestSingleInstanceLock()
const { installCliCommand, removeCliCommand } = require('./capture/cli-installer.cjs') as {
  installCliCommand: (sourcePath: string) => string
  removeCliCommand: (commandPath: string | undefined) => boolean
}
let mainWindow: BrowserWindow | null = null
let waitingForCaptureCleanup = false
let cliPath: string | undefined
let cliError: string | undefined
const captureManager = new CaptureManager()
const captureControlServer = new CaptureControlServer(captureManager)

if (!ownsInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      createWindow()
      return
    }
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })
}

const createWindow = (): void => {
  const isMacOS = process.platform === 'darwin'
  mainWindow = new BrowserWindow({
    ...(isMacOS ? {
      titleBarStyle: 'hidden' as const,
      trafficLightPosition: { x: 16, y: 16 },
      transparent: true,
      hasShadow: false,
      roundedCorners: true,
    } : {}),
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: '',
    icon: join(currentDir, 'nettrace.png'),
    backgroundColor: isMacOS ? '#00000000' : '#10141b',
    webPreferences: {
      preload: join(currentDir, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(currentDir, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

ipcMain.handle(APP_INFO_CHANNEL, (): AppInfo => ({
  name: app.getName(),
  version: app.getVersion(),
  platform: process.platform,
  cliPath,
  cliError,
}))

ipcMain.handle(CAPTURE_STATUS_CHANNEL, () => captureManager.getStatus())
ipcMain.handle(CAPTURE_START_CHANNEL, (_event, options: CaptureStartOptions) => captureManager.start(options))
ipcMain.handle(CAPTURE_STOP_CHANNEL, () => captureManager.stop())
ipcMain.handle(CAPTURE_LIST_CHANNEL, (_event, query: CaptureListQuery) => captureManager.list(query))
ipcMain.handle(CAPTURE_DETAIL_CHANNEL, (_event, revision: number, id: string) => captureManager.detail(revision, id))
ipcMain.handle(CAPTURE_SOCKET_MESSAGE_CHANNEL, (_event, revision: number, connectionId: string, messageId: string) => {
  return captureManager.socketMessage(revision, connectionId, messageId)
})
ipcMain.handle(CAPTURE_CLEAR_HISTORY_CHANNEL, (_event, revision: number) => captureManager.clearHistory(revision))
ipcMain.handle(CAPTURE_CLEAR_SOCKET_MESSAGES_CHANNEL, (_event, revision: number, connectionId: string) => {
  return captureManager.clearSocketMessages(revision, connectionId)
})
captureManager.subscribeStatus((status) => {
  mainWindow?.webContents.send(CAPTURE_STATUS_CHANGED_CHANNEL, status)
})

app.whenReady().then(async () => {
  if (!ownsInstanceLock) return
  if (process.env.ELECTRON_RENDERER_URL) {
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
      process.once(signal, () => app.quit())
    }
  }
  if (process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(nativeImage.createFromPath(join(currentDir, 'nettrace.png')))
  }
  await captureControlServer.start()
  try {
    cliPath = installCliCommand(join(currentDir, 'capture/cli/nettrace.cjs'))
    console.info(`[NetTrace] CLI command installed: ${cliPath}`)
  } catch (error) {
    cliError = error instanceof Error ? error.message : String(error)
    console.warn('[NetTrace] CLI command installation failed:', error)
  }
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}).catch((error: unknown) => {
  console.error('Failed to start NetTrace:', error)
  app.quit()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', (event) => {
  if (waitingForCaptureCleanup) return
  event.preventDefault()
  waitingForCaptureCleanup = true
  void captureManager.stop()
    .then(() => captureControlServer.stop())
    .catch((error: unknown) => console.error('[NetTrace] Failed to stop capture services:', error))
    .finally(() => {
      try {
        if (removeCliCommand(cliPath)) console.info(`[NetTrace] CLI command removed: ${cliPath}`)
      } catch (error) {
        console.error('[NetTrace] Failed to remove CLI command:', error)
      }
      app.quit()
    })
})
