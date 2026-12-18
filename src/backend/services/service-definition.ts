import type { WebContents } from 'electron'
import type { BackendMethod, BackendMethods } from '../../shared/backend-api'

export interface BackendApiDefinition<Method extends BackendMethod = BackendMethod> {
  readonly kind: 'backend-api'
  readonly method: Method
  isValidPayload(payload: unknown): payload is BackendMethods[Method]['payload']
  invoke(payload: unknown, sender: WebContents): unknown
}

export interface BackendServiceLifecycle {
  readonly kind: 'backend-service-lifecycle'
  close: () => void | Promise<void>
}

export const defineBackendApi = <Method extends BackendMethod>(
  method: Method,
  isValidPayload: (payload: unknown) => payload is BackendMethods[Method]['payload'],
  handler: (
    payload: BackendMethods[Method]['payload'],
    sender: WebContents,
  ) => BackendMethods[Method]['result'] | Promise<BackendMethods[Method]['result']>,
): BackendApiDefinition<Method> => ({
  kind: 'backend-api',
  method,
  isValidPayload,
  invoke: (payload, sender) => {
    if (!isValidPayload(payload)) throw new Error('Invalid backend API payload')
    return handler(payload, sender)
  },
})

export const defineBackendServiceLifecycle = (
  close: BackendServiceLifecycle['close'],
): BackendServiceLifecycle => ({ kind: 'backend-service-lifecycle', close })
