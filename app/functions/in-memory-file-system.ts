// @ts-nocheck

/**
 * In-memory `FileSystem` for modern-monaco `Workspace({ customFS })`.
 *
 * Avoids IndexedDB writes so every editor instance is ephemeral and no persistent
 * clutter accumulates.  File writes are synchronous behind the `async` interface
 * which makes type-declaration overwrites predictable and fast.
 *
 * Implements the full `FileSystem` contract from `modern-monaco/workspace` so the
 * LSP worker can `readTextFile`, `readDirectory`, `watch`, etc.
 */

// Vendored types mirroring modern-monaco/workspace.d.ts (not exported at runtime)
type FileSystemEntryType = 0 | 1 | 2 | 64

interface FileStat {
  readonly type: FileSystemEntryType
  readonly ctime: number
  readonly mtime: number
  readonly version: number
  readonly size: number
}

interface FileSystemWatchContext {
  isModelContentChange?: boolean
}

type FileSystemWatchHandle = (
  kind: 'create' | 'modify' | 'remove',
  filename: string,
  type?: number,
  context?: FileSystemWatchContext,
) => void

interface FileSystem {
  copy(source: string, target: string, options?: { overwrite: boolean }): Promise<void>
  createDirectory(dir: string): Promise<void>
  delete(filename: string, options?: { recursive: boolean }): Promise<void>
  readDirectory(filename: string): Promise<[string, number][]>
  readFile(filename: string): Promise<Uint8Array>
  readTextFile(filename: string): Promise<string>
  rename(oldName: string, newName: string, options?: { overwrite: boolean }): Promise<void>
  stat(filename: string): Promise<FileStat>
  writeFile(filename: string, content: string | Uint8Array, context?: FileSystemWatchContext): Promise<void>
  watch(filename: string, options: { recursive: boolean }, handle: FileSystemWatchHandle): () => void
  watch(filename: string, handle: FileSystemWatchHandle): () => void
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

interface IEntry {
  kind: 'file' | 'directory'
  content: string | Uint8Array
  ctime: number
  mtime: number
  version: number
}

interface IWatcher {
  pattern: string
  recursive: boolean
  handle: FileSystemWatchHandle
}

const TEXT_ENCODER = new TextEncoder()
const TEXT_DECODER = new TextDecoder()
const ROOT = '/'

function normalizePath(raw: string): string {
  // Strip file:// protocol so LSP URIs and plain paths resolve identically
  let p = raw.replace(/^file:\/\/(?=\/)/, '')
  if (!p.startsWith(ROOT)) {
    p = `${ROOT}${p}`
  }
  // Collapse consecutive slashes and strip trailing slash (unless root)
  p = p.replace(/\/{2,}/g, '/')
  if (p.length > 1 && p.endsWith('/')) {
    p = p.slice(0, -1)
  }
  return p
}

function parentPath(p: string): string {
  const last = p.lastIndexOf('/')
  return last <= 0 ? ROOT : p.slice(0, last)
}

function entryType(entry: IEntry): FileSystemEntryType {
  return entry.kind === 'directory' ? 2 : 1
}

function statEntry(_path: string, entry: IEntry): FileStat {
  const size = entry.kind === 'file'
    ? (typeof entry.content === 'string' ? TEXT_ENCODER.encode(entry.content).byteLength : entry.content.byteLength)
    : 0
  return {
    type: entryType(entry),
    ctime: entry.ctime,
    mtime: entry.mtime,
    version: entry.version,
    size,
  }
}

export class InMemoryFileSystem implements FileSystem {
  private entries = new Map<string, IEntry>()
  private watchers: IWatcher[] = []

  constructor() {
    // Ensure the root directory always exists
    this.entries.set(ROOT, {
      kind: 'directory',
      content: '',
      ctime: Date.now(),
      mtime: Date.now(),
      version: 1,
    })
  }

  // -----------------------------------------------------------------------
  // Helpers
  // -----------------------------------------------------------------------

  private ensureDir(dir: string): void {
    if (dir === ROOT) return
    const parent = parentPath(dir)
    if (!this.entries.has(parent) && parent !== ROOT) {
      this.ensureDir(parent)
    }
    if (!this.entries.has(dir)) {
      this.entries.set(dir, {
        kind: 'directory',
        content: '',
        ctime: Date.now(),
        mtime: Date.now(),
        version: 1,
      })
    }
  }

  private mustGet(path: string, expectKind?: 'file' | 'directory'): IEntry {
    const entry = this.entries.get(path)
    if (!entry) {
      throw new NotFoundError(path)
    }
    if (expectKind && entry.kind !== expectKind) {
      throw new NotFoundError(path)
    }
    return entry
  }

  private notifyWatchers(kind: 'create' | 'modify' | 'remove', filename: string, context?: FileSystemWatchContext): void {
    for (const w of this.watchers) {
      const matches = w.recursive
        ? filename.startsWith(w.pattern === ROOT ? ROOT : `${w.pattern}/`)
        : filename === w.pattern
      if (matches) {
        w.handle(kind, filename, 1, context)
      }
    }
  }

  // -----------------------------------------------------------------------
  // FileSystem contract
  // -----------------------------------------------------------------------

  async stat(filename: string): Promise<FileStat> {
    const path = normalizePath(filename)
    const entry = this.mustGet(path)
    return statEntry(path, entry)
  }

  async readFile(filename: string): Promise<Uint8Array> {
    const path = normalizePath(filename)
    const entry = this.mustGet(path, 'file')
    if (typeof entry.content === 'string') {
      return TEXT_ENCODER.encode(entry.content)
    }
    return new Uint8Array(entry.content)
  }

  async readTextFile(filename: string): Promise<string> {
    const path = normalizePath(filename)
    const entry = this.mustGet(path, 'file')
    if (typeof entry.content === 'string') {
      return entry.content
    }
    return TEXT_DECODER.decode(entry.content)
  }

  async readDirectory(dirname: string): Promise<[string, number][]> {
    const dir = normalizePath(dirname)
    this.mustGet(dir, 'directory')

    const prefix = dir === ROOT ? ROOT : `${dir}/`
    const result: [string, number][] = []

    for (const [p, entry] of this.entries) {
      if (p === dir) continue
      if (!p.startsWith(prefix)) continue
      const rest = p.slice(prefix.length)
      // Only direct children (no intermediate slashes)
      if (rest.includes('/')) continue
      result.push([rest, entryType(entry)])
    }

    return result
  }

  async createDirectory(dirname: string): Promise<void> {
    const dir = normalizePath(dirname)
    if (this.entries.has(dir)) return
    this.ensureDir(dir)
  }

  async writeFile(
    filename: string,
    content: string | Uint8Array,
    context?: FileSystemWatchContext,
  ): Promise<void> {
    const path = normalizePath(filename)
    const parent = parentPath(path)
    this.ensureDir(parent)

    const existed = this.entries.has(path)
    const entry = this.entries.get(path)

    this.entries.set(path, {
      kind: 'file',
      content,
      ctime: existed && entry ? entry.ctime : Date.now(),
      mtime: Date.now(),
      version: existed && entry ? entry.version + 1 : 1,
    })

    if (!context?.isModelContentChange) {
      this.notifyWatchers(existed ? 'modify' : 'create', path, context)
    }
  }

  async delete(filename: string, options?: { recursive: boolean }): Promise<void> {
    const path = normalizePath(filename)
    this.mustGet(path)

    const toRemove: string[] = [path]

    if (options?.recursive) {
      const prefix = path === ROOT ? ROOT : `${path}/`
      for (const p of this.entries.keys()) {
        if (p !== path && p.startsWith(prefix)) {
          toRemove.push(p)
        }
      }
    }

    for (const p of toRemove) {
      this.entries.delete(p)
    }

    this.notifyWatchers('remove', path)
  }

  async rename(oldName: string, newName: string, options?: { overwrite: boolean }): Promise<void> {
    const oldPath = normalizePath(oldName)
    const newPath = normalizePath(newName)
    const entry = this.mustGet(oldPath)

    if (this.entries.has(newPath) && !options?.overwrite) {
      throw new Error(`Cannot rename: ${newPath} already exists`)
    }

    this.ensureDir(parentPath(newPath))
    this.entries.set(newPath, { ...entry, mtime: Date.now(), version: entry.version + 1 })
    this.entries.delete(oldPath)
  }

  async copy(source: string, target: string, options?: { overwrite: boolean }): Promise<void> {
    const srcPath = normalizePath(source)
    const tgtPath = normalizePath(target)
    const entry = this.mustGet(srcPath)

    if (this.entries.has(tgtPath) && !options?.overwrite) {
      throw new Error(`Cannot copy: ${tgtPath} already exists`)
    }

    this.ensureDir(parentPath(tgtPath))
    this.entries.set(tgtPath, { ...entry, ctime: Date.now(), mtime: Date.now(), version: 1 })
  }

  watch(
    filename: string,
    optionsOrHandle: { recursive: boolean } | FileSystemWatchHandle,
    maybeHandle?: FileSystemWatchHandle,
  ): () => void {
    let pattern: string
    let recursive: boolean
    let handle: FileSystemWatchHandle

    if (typeof optionsOrHandle === 'function') {
      pattern = normalizePath(filename)
      recursive = false
      handle = optionsOrHandle
    } else {
      pattern = normalizePath(filename)
      recursive = optionsOrHandle.recursive
      handle = maybeHandle!
    }

    const watcher: IWatcher = { pattern, recursive, handle }
    this.watchers.push(watcher)

    return () => {
      const idx = this.watchers.indexOf(watcher)
      if (idx !== -1) {
        this.watchers.splice(idx, 1)
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Re-export the NotFoundError class from modern-monaco for consistent API
// ---------------------------------------------------------------------------

import { NotFoundError as _NotFoundError } from 'modern-monaco/workspace'
const NotFoundError = _NotFoundError
export { NotFoundError }
