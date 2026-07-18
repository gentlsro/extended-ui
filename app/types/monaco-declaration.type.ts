export type IMonacoDeclaration = {
  /**
   * The import map of the declaration
   */
  importMap?: Record<string, string>

  /**
   * The declarations of the declaration
   */
  declarations?: string[]

  /**
   * Extra virtual files for the Monaco workspace (e.g. bundled `.d.ts` modules referenced via `import('./file.d.ts')` from `declare global`).
   */
  workspaceFiles?: Record<string, string>
}
