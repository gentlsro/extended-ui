import type * as Monaco from 'monaco-editor'
import { expect, it, vi } from 'vitest'
import { acquireMonacoTypes } from '../app/functions/monaco-type-acquisition.client'

// Hosts can use a native compiler that cannot run in the browser.
vi.mock('typescript', () => {
  throw new Error('Host compiler is unavailable in the browser')
})

it('registers package declarations in both Monaco workers without the host compiler', async ({ onTestFinished }) => {
  const declaration = 'export declare const amount: number'
  const path = 'file:///node_modules/example/index.d.ts'
  const typescriptDefaults = {
    addExtraLib: vi.fn(),
  }
  const javascriptDefaults = {
    addExtraLib: vi.fn(),
  }
  const monaco = {
    languages: {
      typescript: { typescriptDefaults, javascriptDefaults },
    },
  } as unknown as typeof Monaco

  onTestFinished(() => {
    vi.unstubAllGlobals()
  })
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('/example@1.2.3/flat')) {
      return Response.json({
        files: [
          { name: '/index.d.ts' },
        ],
      })
    }
    if (url.endsWith('/example@1.2.3/package.json')) {
      return Response.json({ types: 'index.d.ts' })
    }
    if (url.endsWith('/example@1.2.3/index.d.ts')) {
      return new Response(declaration)
    }

    throw new Error(`Unexpected type acquisition URL ${url}`)
  })

  await acquireMonacoTypes(monaco, [
    { name: 'example', version: '1.2.3' },
  ])

  expect(typescriptDefaults.addExtraLib).toHaveBeenCalledWith(declaration, path)
  expect(javascriptDefaults.addExtraLib).toHaveBeenCalledWith(declaration, path)
})
