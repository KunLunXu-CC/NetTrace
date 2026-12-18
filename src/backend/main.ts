import { app, BrowserWindow, nativeImage } from 'electron'
import { join } from 'node:path'
import { captureManager } from './capture/runtime'
import { CaptureControlServer } from './capture/control-server'
import { CAPTURE_STATUS_CHANGED_CHANNEL } from '../shared/app-info'
import { closeBackendServices, registerBackendServices } from './services/register-services'
import { setCliCommandStatus } from './app-info-state'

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

captureManager.subscribeStatus((status) => {
  mainWindow?.webContents.send(CAPTURE_STATUS_CHANGED_CHANNEL, status)
})

app.whenReady().then(async () => {
  if (!ownsInstanceLock) return
  registerBackendServices()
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
    setCliCommandStatus(cliPath, undefined)
    console.info(`[NetTrace] CLI command installed: ${cliPath}`)
  } catch (error) {
    const cliError = error instanceof Error ? error.message : String(error)
    setCliCommandStatus(undefined, cliError)
    console.warn('[NetTrace] CLI command installation failed:', cliError)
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
  void closeBackendServices()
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
