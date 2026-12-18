import { createServer, type Server, type Socket } from 'node:net'
import { spawn, type ChildProcess } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CaptureListQuery, CaptureRecord, CaptureStartOptions, CaptureStatus } from '../../shared/app-info'
import { CaptureHistory } from './capture-history'
import { CdpCapture } from './cdp-capture'

const BUILT_HOOK_PATH = fileURLToPath(new URL('../main/capture/node-hook.cjs', import.meta.url))

export class CaptureManager {
  private server: Server | null = null
  private child: ChildProcess | null = null
  private socketDirectory: string | null = null
  private captureSockets = new Set<Socket>()
  private readonly history = new CaptureHistory()
  private statusListeners = new Set<(status: CaptureStatus) => void>()
  private revision = 0
  private cdpCapture: CdpCapture | null = null
  private devtoolsPort: number | undefined
  private activeCwd: string | undefined
  private activeCommand: string | undefined
  private activeCaptureBodies = false
  private outputListeners = new Set<(stream: 'stdout' | 'stderr', chunk: Buffer) => void>()
  private exitListeners = new Set<(code: number | null, signal: NodeJS.Signals | null) => void>()
  private starting = false
  private startGeneration = 0

  start = async (options: CaptureStartOptions): Promise<{ pid: number; devtoolsPort: number }> => {
    if (this.child || this.starting) throw new Error('已有捕获会话正在运行或启动中')
    this.starting = true
    try {
      return await this.startProcess(options)
    } catch (error) {
      this.child = null
      this.clearCapture()
      await this.closeServer()
      throw error
    } finally {
      this.starting = false
    }
  }

  private startProcess = async (options: CaptureStartOptions): Promise<{ pid: number; devtoolsPort: number }> => {
    const generation = this.startGeneration
    const cwd = resolve(options.cwd.trim())
    const command = options.command.trim()
    if (!command) throw new Error('请输入要启动的命令')
    if (!statSync(cwd, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`项目目录不存在：${cwd}`)
    const devtoolsPort = options.devtoolsPort ?? await findFreePort()
    if (generation !== this.startGeneration) throw new Error('启动已取消')

    const hookPath = resolve(dirname(fileURLToPath(import.meta.url)), 'capture/node-hook.cjs')
    if (!existsSync(hookPath) && !existsSync(BUILT_HOOK_PATH)) throw new Error(`找不到请求采集 hook：${hookPath}`)
    const selectedHookPath = existsSync(hookPath) ? hookPath : BUILT_HOOK_PATH
    this.socketDirectory = mkdtempSync(join(tmpdir(), 'nettrace-'))
    const socketPath = join(this.socketDirectory, 'capture.sock')
    const server = createServer((socket) => this.acceptRecord(socket, generation))
    this.server = server
    await new Promise<void>((resolvePromise, reject) => {
      server.once('error', reject)
      server.listen(socketPath, () => {
        server.removeListener('error', reject)
        resolvePromise()
      })
    })
    if (generation !== this.startGeneration) throw new Error('启动已取消')
    chmodSync(socketPath, 0o600)
    const env = { ...process.env, ...options.env }
    const existingOptions = env.NODE_OPTIONS ?? ''
    const escapedHookPath = selectedHookPath.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    const requireOption = `--require="${escapedHookPath}"`
    env.NODE_OPTIONS = `${existingOptions} ${requireOption}`.trim()
    env.NETTRACE_CAPTURE_SOCKET = socketPath
    env.NETTRACE_CAPTURE_BODIES = options.captureBodies ? '1' : '0'
    env.NETTRACE_CAPTURE_CDP_PORT = String(devtoolsPort)
    this.devtoolsPort = devtoolsPort

    this.activeCwd = cwd
    this.activeCommand = [command, ...(options.args ?? [])].join(' ')
    this.activeCaptureBodies = options.captureBodies
    this.cdpCapture = new CdpCapture((record) => this.publish(record, generation), options.captureBodies, devtoolsPort)
    const shell = options.shell ?? (options.args === undefined || process.platform === 'win32')
    this.child = spawn(command, options.args ?? [], {
      cwd,
      env,
      shell,
      detached: process.platform !== 'win32',
      stdio: ['inherit', 'pipe', 'pipe'],
    })
    const child = this.child
    child.stdout?.on('data', (chunk: Buffer) => this.publishOutput('stdout', chunk))
    child.stderr?.on('data', (chunk: Buffer) => this.publishOutput('stderr', chunk))
    child.once('exit', () => {
      if (this.child !== child) return
      this.clearCapture()
      void this.closeServer()
    })
    child.once('close', () => {
      if (this.child !== child) return
      this.child = null
      this.clearCapture()
      void this.closeServer()
      for (const listener of this.exitListeners) listener(child.exitCode, child.signalCode)
    })
    await new Promise<void>((resolvePromise, reject) => {
      child.once('spawn', () => {
        if (generation === this.startGeneration) {
          this.revision += 1
          this.cdpCapture?.start()
          this.publishStatus()
        }
        resolvePromise()
      })
      child.once('error', reject)
    })
    return { pid: child.pid ?? 0, devtoolsPort }
  }

  stop = async (): Promise<void> => {
    this.startGeneration += 1
    const child = this.child
    this.clearCapture()
    const closingServer = this.starting && !child ? undefined : this.closeServer()
    if (child) {
      if (child.exitCode === null && child.signalCode === null) signalProcessTree(child, 'SIGTERM')
      await new Promise<void>((resolvePromise) => {
        let closed = false
        let graceTimer: ReturnType<typeof setTimeout> | undefined
        let killTimer: ReturnType<typeof setTimeout> | undefined
        const finish = () => {
          if (closed) return
          closed = true
          if (graceTimer) clearTimeout(graceTimer)
          if (killTimer) clearTimeout(killTimer)
          child.removeListener('close', finish)
          resolvePromise()
        }
        child.once('close', finish)
        graceTimer = setTimeout(() => {
          if (closed) return
          signalProcessTree(child, 'SIGKILL')
          killTimer = setTimeout(finish, 1000)
        }, 3000)
      })
    }
    if (this.child === child) this.child = null
    await closingServer
  }

  getStatus = (): CaptureStatus => {
    return {
      revision: this.revision,
      running: Boolean(this.child && this.activeCwd),
      pid: this.activeCwd ? this.child?.pid : undefined,
      devtoolsPort: this.devtoolsPort,
      cwd: this.activeCwd,
      command: this.activeCommand,
      captureBodies: this.activeCaptureBodies,
    }
  }

  list = (query: CaptureListQuery) => query.revision === this.revision ? this.history.list(query) : null

  detail = (revision: number, id: string) => revision === this.revision ? this.history.detail(id) : null

  socketMessage = (revision: number, connectionId: string, messageId: string) => {
    return revision === this.revision ? this.history.socketMessage(connectionId, messageId) : null
  }

  clearHistory = (revision: number): boolean => {
    if (!this.activeCwd || revision !== this.revision) return false
    this.history.clear()
    return true
  }

  clearSocketMessages = (revision: number, connectionId: string): boolean => {
    if (!this.activeCwd || revision !== this.revision) return false
    return this.history.clearSocketMessages(connectionId)
  }

  subscribeStatus = (listener: (status: CaptureStatus) => void): (() => void) => {
    this.statusListeners.add(listener)
    return () => this.statusListeners.delete(listener)
  }

  private publishStatus = (): void => {
    const status = this.getStatus()
    for (const listener of this.statusListeners) listener(status)
  }

  private clearCapture = (): void => {
    if (!this.activeCwd) return
    this.activeCwd = undefined
    this.activeCommand = undefined
    this.devtoolsPort = undefined
    this.activeCaptureBodies = false
    this.history.clear()
    this.cdpCapture?.stop()
    this.cdpCapture = null
    this.revision += 1
    this.publishStatus()
  }

  subscribeOutput = (listener: (stream: 'stdout' | 'stderr', chunk: Buffer) => void): (() => void) => {
    this.outputListeners.add(listener)
    return () => this.outputListeners.delete(listener)
  }

  subscribeExit = (listener: (code: number | null, signal: NodeJS.Signals | null) => void): (() => void) => {
    this.exitListeners.add(listener)
    return () => this.exitListeners.delete(listener)
  }

  private acceptRecord = (socket: Socket, generation: number): void => {
    if (generation !== this.startGeneration || !this.activeCwd) {
      socket.destroy()
      return
    }
    this.captureSockets.add(socket)
    socket.on('close', () => this.captureSockets.delete(socket))
    socket.on('error', () => socket.destroy())
    let buffer = ''
    socket.setEncoding('utf8')
    socket.on('data', (chunk: string) => {
      buffer += chunk
      if (buffer.length > 16 * 1024 * 1024) {
        socket.destroy()
        return
      }
      let newline = buffer.indexOf('\n')
      while (newline >= 0) {
        const line = buffer.slice(0, newline)
        buffer = buffer.slice(newline + 1)
        newline = buffer.indexOf('\n')
        try {
          const record = JSON.parse(line) as CaptureRecord
          if (!record.id || !record.url || !record.method) continue
          record.id = `${record.processId}-${record.id}`
          this.publish(record, generation)
        } catch {
          // Ignore malformed or partial records from a child process.
        }
      }
    })
  }

  private publish = (record: CaptureRecord, generation: number): void => {
    if (!this.activeCwd || generation !== this.startGeneration) return
    this.history.add(record)
  }

  private publishOutput = (stream: 'stdout' | 'stderr', chunk: Buffer): void => {
    for (const listener of this.outputListeners) listener(stream, chunk)
    if (this.outputListeners.size > 0) return
    const output = stream === 'stdout' ? process.stdout : process.stderr
    output.write(chunk)
  }

  private closeServer = async (): Promise<void> => {
    const server = this.server
    const directory = this.socketDirectory
    this.server = null
    this.socketDirectory = null
    for (const socket of this.captureSockets) socket.destroy()
    this.captureSockets.clear()
    if (server) await new Promise<void>((resolvePromise) => server.close(() => resolvePromise()))
    if (directory) rmSync(directory, { recursive: true, force: true })
  }
}

const signalProcessTree = (child: ChildProcess, signal: NodeJS.Signals): void => {
  if (!child.pid) return
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' })
    killer.unref()
    return
  }
  try {
    process.kill(-child.pid, signal)
  } catch {
    child.kill(signal)
  }
}

const findFreePort = async (): Promise<number> => {
  const server = createServer()
  await new Promise<void>((resolvePromise, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolvePromise())
  })
  const address = server.address()
  await new Promise<void>((resolvePromise) => server.close(() => resolvePromise()))
  if (!address || typeof address === 'string') throw new Error('无法分配 Chromium 调试端口')
  return address.port
}
