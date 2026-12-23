import type { IMonacoDeclaration } from '../types/monaco-declaration.type'
import type { ATABootstrapConfig } from '@typescript/ata'
import type * as Monaco from 'monaco-editor'

const acquisitionByPackage = new Map<string, Promise<boolean>>()
const acquiredFiles = new Map<string, {
  code: string
  disposables: Monaco.IDisposable[]
}>()
const nodeBuiltinTypes = new Set([
  'assert',
  'async_hooks',
  'buffer',
  'child_process',
  'cluster',
  'console',
  'constants',
  'crypto',
  'dgram',
  'diagnostics_channel',
  'dns',
  'domain',
  'events',
  'fs',
  'http',
  'http2',
  'https',
  'inspector',
  'module',
  'net',
  'os',
  'path',
  'perf_hooks',
  'process',
  'punycode',
  'querystring',
  'readline',
  'repl',
  'stream',
  'string_decoder',
  'sys',
  'timers',
  'tls',
  'trace_events',
  'tty',
  'url',
  'util',
  'v8',
  'vm',
  'wasi',
  'worker_threads',
  'zlib',
])

let acquisitionQueue = Promise.resolve()
let acquireTypes: ((source: string) => Promise<void>) | undefined

export async function acquireMonacoTypes(
  monaco: typeof Monaco,
  typePackages: NonNullable<IMonacoDeclaration['typePackages']>,
) {
  await Promise.all(typePackages.map(typePackage => acquirePackage(monaco, typePackage)))
}

function acquirePackage(
  monaco: typeof Monaco,
  typePackage: NonNullable<IMonacoDeclaration['typePackages']>[number],
) {
  const key = `${typePackage.name}@${typePackage.version}`
  const existing = acquisitionByPackage.get(key)
  if (existing) {
    return existing
  }

  const acquisition = acquisitionQueue
    .then(() => acquirePackageTypes(monaco, typePackage))
    .catch(() => false)
  acquisitionQueue = acquisition.then(() => undefined)
  acquisitionByPackage.set(key, acquisition)

  return acquisition
}

async function acquirePackageTypes(
  monaco: typeof Monaco,
  typePackage: NonNullable<IMonacoDeclaration['typePackages']>[number],
) {
  const [{ setupTypeAcquisition }, { default: typescript }] = await Promise.all([
    import('@typescript/ata'),
    import('typescript-browser'),
  ])

  // ATA calls preProcessFile on the browser compiler. Its declared peer can be native TS 7,
  // which only exports version information.
  const compiler: Pick<typeof typescript, 'preProcessFile'> = typescript
  acquireTypes ??= setupTypeAcquisition({
    projectName: 'gentl-monaco',
    typescript: compiler as typeof compiler & ATABootstrapConfig['typescript'],
    fetcher: fetchTypePackage,
    delegate: {
      finished(files) {
        syncAcquiredFiles(monaco, files)
      },
    },
    logger: {
      log() {},
      error() {},
      groupCollapsed() {},
      groupEnd() {},
    },
  })

  await acquireTypes(`import '${typePackage.name}' // types: ${typePackage.version}`)

  return true
}

function syncAcquiredFiles(monaco: typeof Monaco, files: Map<string, string>) {
  for (const [path, code] of files) {
    const existing = acquiredFiles.get(path)
    if (existing?.code === code) {
      continue
    }
    existing?.disposables.forEach(disposable => disposable.dispose())

    const filePath = `file://${path}`
    acquiredFiles.set(path, {
      code,
      disposables: [
        monaco.languages.typescript.typescriptDefaults.addExtraLib(code, filePath),
        monaco.languages.typescript.javascriptDefaults.addExtraLib(code, filePath),
      ],
    })
  }
}

function fetchTypePackage(input: RequestInfo | URL, init?: RequestInit) {
  const url = input.toString()
  if (isNodeBuiltinTypesRequest(url)) {
    return Promise.resolve(new Response(null, { status: 404 }))
  }

  return fetch(input, init)
}

export function isNodeBuiltinTypesRequest(url: string) {
  const match = decodeURIComponent(new URL(url).pathname).match(/\/npm\/@types\/([^@/]+)/)

  return match?.[1] != null && nodeBuiltinTypes.has(match[1])
}
