import type { Workspace } from 'modern-monaco'

function wrapGlobalDeclarations(declarations: string) {
  return `declare global {\n${declarations}\n}\n\nexport {}\n`
}

export async function writeMonacoGlobalDeclarations(payload: {
  workspace: InstanceType<typeof Workspace>
  declarations: string
}) {
  const { workspace, declarations } = payload

  await workspace.fs.writeFile('global-declarations.d.ts', wrapGlobalDeclarations(declarations))
}
