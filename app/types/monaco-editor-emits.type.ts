export type IMonacoEditorEmits = {
  (e: 'focus'): void
  (e: 'blur'): void
  (e: 'diagnostics', diagnostics: IMonacoDiagnostic[]): void
}

export type IMonacoDiagnostic = {
  severity: 'error' | 'warning' | 'info' | 'hint'
  code?: string
  message: string
  startLineNumber: number
  startColumn: number
  endLineNumber: number
  endColumn: number
}
