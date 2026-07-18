import type { Workspace } from 'modern-monaco'

// Functions
import { initMonacoWorkspace } from '../functions/init-monaco-workspace'

export const MONACO_WORKSPACE_INJECTION_KEY = Symbol('monaco-workspace')

function createStore(injectionKey?: string) {
  const injectionState = createInjectionState(() => {
    // Workspace
    const workspace = shallowRef<InstanceType<typeof Workspace>>(initMonacoWorkspace())

    return { workspace }
  }, { injectionKey })

  return injectionState
}

export function useMonacoWorkspace() {
  let injectionKey = injectLocal<string>(MONACO_WORKSPACE_INJECTION_KEY)

  if (!injectionKey) {
    const uuid = generateUUID()
    provideLocal(MONACO_WORKSPACE_INJECTION_KEY, uuid)
    injectionKey = uuid
  }

  const [useProvideMonacoWorkspace, useConsumeMonacoWorkspace] = createStore(injectionKey)!

  return useConsumeMonacoWorkspace() ?? useProvideMonacoWorkspace()
}
