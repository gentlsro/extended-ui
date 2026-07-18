import type { IMonacoDeclaration } from '../types/monaco-declaration.type'

export function createDeclarationFiles(declarations: Array<IMonacoDeclaration>) {
  const importMap: Record<string, string> = {}
  const files: Record<string, string> = {}
  const declarationsArrays: Array<string[]> = []

  for (const declaration of declarations) {
    if (declaration.importMap) {
      Object.assign(importMap, declaration.importMap)
    }

    if (declaration.declarations) {
      declarationsArrays.push(declaration.declarations)
    }

    if (declaration.workspaceFiles) {
      Object.assign(files, declaration.workspaceFiles)
    }
  }

  return { importMap, files, declarations: declarationsArrays }
}
