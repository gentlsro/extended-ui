import type { IMonacoDeclaration } from '../types/monaco-declaration.type'

export function createDeclarationFiles(declarations: Array<IMonacoDeclaration>) {
  const files: Record<string, string> = {}
  const declarationsArrays: Array<string[]> = []
  const typePackages = new Map<string, { name: string, version: string }>()

  for (const declaration of declarations) {
    for (const typePackage of declaration.typePackages ?? []) {
      typePackages.set(`${typePackage.name}@${typePackage.version}`, typePackage)
    }

    if (declaration.declarations) {
      declarationsArrays.push(declaration.declarations)
    }

    if (declaration.workspaceFiles) {
      Object.assign(files, declaration.workspaceFiles)
    }
  }

  return {
    files,
    declarations: declarationsArrays,
    typePackages: Array.from(typePackages.values()),
  }
}
