import type { initMonacoInstance } from './init-monaco-instance'

export async function updateMonacoImportMap(payload: {
  monacoInstance: Awaited<ReturnType<typeof initMonacoInstance>>
  importMap: Record<string, string>
}) {
  const { monacoInstance, importMap } = payload

  if (!monacoInstance) {
    return
  }

  // TODO: Implement
  console.log('Import map changed...')
}
