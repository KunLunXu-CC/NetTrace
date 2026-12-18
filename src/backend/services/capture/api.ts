import type { CaptureListQuery, CaptureStartOptions, CaptureResourceType } from '../../../shared/app-info'
import { CAPTURE_RESOURCE_TYPES } from '../../../shared/capture-type'
import { captureManager } from '../../capture/runtime'
import { defineBackendApi, defineBackendServiceLifecycle } from '../service-definition'

type JsonRecord = Record<string, unknown>

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isEmptyPayload = (payload: unknown): payload is null => payload === null

const isCaptureStartOptions = (payload: unknown): payload is CaptureStartOptions =>
  isRecord(payload) &&
  typeof payload.cwd === 'string' &&
  typeof payload.command === 'string' &&
  typeof payload.captureBodies === 'boolean' &&
  (payload.args === undefined || (Array.isArray(payload.args) && payload.args.every((item) => typeof item === 'string'))) &&
  (payload.shell === undefined || typeof payload.shell === 'boolean') &&
  (payload.devtoolsPort === undefined || (Number.isInteger(payload.devtoolsPort) && Number(payload.devtoolsPort) > 0)) &&
  (payload.env === undefined || (
    isRecord(payload.env) && Object.values(payload.env).every((value) => typeof value === 'string' || value === undefined)
  ))

const isCaptureResourceType = (value: unknown): value is CaptureResourceType =>
  typeof value === 'string' && (CAPTURE_RESOURCE_TYPES as readonly string[]).includes(value)

const isCaptureListQuery = (payload: unknown): payload is CaptureListQuery =>
  isRecord(payload) &&
  Number.isInteger(payload.revision) &&
  typeof payload.filter === 'string' &&
  (payload.type === 'all' || isCaptureResourceType(payload.type))

const isRevisionPayload = (payload: unknown): payload is { revision: number } =>
  isRecord(payload) && Number.isInteger(payload.revision)

const isDetailPayload = (payload: unknown): payload is { revision: number; id: string } =>
  isRecord(payload) && Number.isInteger(payload.revision) && typeof payload.id === 'string' && payload.id.length > 0

const isSocketMessagePayload = (payload: unknown): payload is {
  revision: number
  connectionId: string
  messageId: string
} => isRecord(payload) && Number.isInteger(payload.revision) &&
  typeof payload.connectionId === 'string' && payload.connectionId.length > 0 &&
  typeof payload.messageId === 'string' && payload.messageId.length > 0

const isClearSocketMessagesPayload = (payload: unknown): payload is { revision: number; connectionId: string } =>
  isRecord(payload) && Number.isInteger(payload.revision) &&
  typeof payload.connectionId === 'string' && payload.connectionId.length > 0

export const getCaptureStatus = defineBackendApi<'capture.getStatus'>(
  'capture.getStatus', isEmptyPayload, () => captureManager.getStatus(),
)

export const startCapture = defineBackendApi<'capture.start'>(
  'capture.start', isCaptureStartOptions, (options) => captureManager.start(options),
)

export const stopCapture = defineBackendApi<'capture.stop'>(
  'capture.stop', isEmptyPayload, () => captureManager.stop(),
)

export const getCaptureList = defineBackendApi<'capture.list'>(
  'capture.list', isCaptureListQuery, (query) => captureManager.list(query),
)

export const getCaptureDetail = defineBackendApi<'capture.detail'>(
  'capture.detail', isDetailPayload, ({ revision, id }) => captureManager.detail(revision, id),
)

export const getSocketMessage = defineBackendApi<'capture.socketMessage'>(
  'capture.socketMessage', isSocketMessagePayload,
  ({ revision, connectionId, messageId }) => captureManager.socketMessage(revision, connectionId, messageId),
)

export const clearCaptureHistory = defineBackendApi<'capture.clearHistory'>(
  'capture.clearHistory', isRevisionPayload, ({ revision }) => captureManager.clearHistory(revision),
)

export const clearSocketMessages = defineBackendApi<'capture.clearSocketMessages'>(
  'capture.clearSocketMessages', isClearSocketMessagesPayload,
  ({ revision, connectionId }) => captureManager.clearSocketMessages(revision, connectionId),
)

export const captureLifecycle = defineBackendServiceLifecycle(() => captureManager.stop())
