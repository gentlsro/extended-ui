export type IMonacoDeclaration = {
  /**
   * Exact npm packages whose declarations should be acquired in the browser.
   */
  typePackages?: Array<{
    name: string
    version: string
  }>

  /**
   * The declarations of the declaration
   */
  declarations?: string[]

  /**
   * Extra virtual files for the Monaco workspace (e.g. bundled `.d.ts` modules referenced via `import('./file.d.ts')` from `declare global`).
   */
  workspaceFiles?: Record<string, string>
}
