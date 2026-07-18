import type { InitOptions, Workspace } from 'modern-monaco'
import { init } from 'modern-monaco'

export function initMonacoInstance(payload: {
  workspace: InstanceType<typeof Workspace>
  initOptions?: InitOptions
}) {
  const { workspace, initOptions } = payload
  const {
    langs = [
      'html',
      'javascript',
      'typescript',
      'yaml',
      'json',
      'jsonc',
      'css',
    ],
    themes = [
      'vitesse-light',
      'one-dark-pro',
    ],
    lsp = {
      typescript: {
        compilerOptions: { types: ['global-declarations'] },
      },
    },
  } = initOptions ?? {}

  return init({
    workspace,
    langs,
    lsp,
    themes,
  })
}
