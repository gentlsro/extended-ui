import type { Workspace } from 'modern-monaco'

function wrapGlobalDeclarations(declarations: string) {
  return `declare global {\n${declarations}\n}\n\nexport {}\n`
}

export async function updateMonacoGlobalDeclarations(payload: {
  workspace: InstanceType<typeof Workspace>
  globalDeclarationsString: string
}) {
  const { workspace, globalDeclarationsString } = payload
  const value = await workspace.fs.readTextFile('global-declarations.d.ts')

  if (value) {
    await workspace.fs.delete('global-declarations.d.ts').catch(() => {})
    await workspace.fs.writeFile('global-declarations.d.ts', wrapGlobalDeclarations(globalDeclarationsString))
    // console.log('Log ~ getGlobalDeclarationsModel():', wrapGlobalDeclarations(globalDeclarationsString).slice(0, 500))
  }
}
