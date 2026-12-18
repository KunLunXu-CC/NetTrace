import { createRequire } from 'node:module'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ipcMain, type WebContents } from 'electron'
import { BACKEND_IPC_CHANNEL, type BackendMethod } from '../../shared/backend-api'
import type { BackendApiDefinition, BackendServiceLifecycle } from './service-definition'

type JsonRecord = Record<string, unknown>

interface RegisteredBackendApi {
  isValidPayload(payload: unknown): boolean
  invoke(payload: unknown, sender: WebContents): unknown
}

const backendApis = new Map<BackendMethod, RegisteredBackendApi>()
const serviceLifecycles: BackendServiceLifecycle[] = []
const requireService = createRequire(join(__dirname, 'index.js'))
let servicesRegistered = false

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isBackendApiDefinition = (value: unknown): value is BackendApiDefinition =>
  isRecord(value) &&
  value.kind === 'backend-api' &&
  typeof value.method === 'string' &&
  value.method.length > 0 &&
  typeof value.isValidPayload === 'function' &&
  typeof value.invoke === 'function'

const isBackendServiceLifecycle = (value: unknown): value is BackendServiceLifecycle =>
  isRecord(value) &&
  value.kind === 'backend-service-lifecycle' &&
  typeof value.close === 'function'

const listServiceModules = (directory: string): string[] => {
  if (!existsSync(directory)) throw new Error(`Backend services directory not found: ${directory}`)

  return readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name))
    .flatMap((entry) => {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) return listServiceModules(path)
      if (entry.name === 'register-services.js') return []
      return entry.isFile() && entry.name.endsWith('.js') ? [path] : []
    })
}

const registerServiceExports = (exportsValue: unknown): void => {
  if (!isRecord(exportsValue)) return

  for (const exportedValue of Object.values(exportsValue)) {
    if (isBackendApiDefinition(exportedValue)) {
      if (backendApis.has(exportedValue.method)) {
        throw new Error(`Duplicate backend API method: ${exportedValue.method}`)
      }
      backendApis.set(exportedValue.method as BackendMethod, exportedValue)
    } else if (isBackendServiceLifecycle(exportedValue)) {
      serviceLifecycles.push(exportedValue)
    }
  }
}

const isValidBackendRequest = (value: unknown): value is JsonRecord & {
  method: string
  payload: unknown
} => isRecord(value) && typeof value.method === 'string' && 'payload' in value

export const registerBackendServices = (): void => {
  if (servicesRegistered) return

  const servicesDirectory = join(__dirname, 'services')
  for (const modulePath of listServiceModules(servicesDirectory)) {
    registerServiceExports(requireService(modulePath) as unknown)
  }

  ipcMain.handle(BACKEND_IPC_CHANNEL, (event, request: unknown) => {
    if (!isValidBackendRequest(request)) throw new Error('Invalid backend request')
    const api = backendApis.get(request.method as BackendMethod)
    if (!api || !api.isValidPayload(request.payload)) {
      throw new Error('Unknown backend API method or invalid payload')
    }
    return api.invoke(request.payload, event.sender)
  })

  servicesRegistered = true
}

export const closeBackendServices = async (): Promise<void> => {
  await Promise.all(serviceLifecycles.map((service) => service.close()))
}
