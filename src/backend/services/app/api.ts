import { app } from 'electron'
import { getCliCommandStatus } from '../../app-info-state'
import { defineBackendApi } from '../service-definition'

const isEmptyPayload = (payload: unknown): payload is null => payload === null

export const getAppInfo = defineBackendApi<'app.getInfo'>(
  'app.getInfo',
  isEmptyPayload,
  () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    ...getCliCommandStatus(),
  }),
)
