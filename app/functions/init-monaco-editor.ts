// Functions
import type { initMonacoInstance } from './init-monaco-instance'

export function initMonacoEditor(payload: {
  el: HTMLDivElement
  monacoInstance: Awaited<ReturnType<typeof initMonacoInstance>>
  readonly?: boolean
}) {
  const { el, monacoInstance, readonly } = payload

  return monacoInstance.editor.create(el, {
    minimap: { enabled: true },
    automaticLayout: true,
    fontSize: 14,
    lineNumbers: 'on',
    readOnly: readonly ?? false,
    model: null,
  })
}
