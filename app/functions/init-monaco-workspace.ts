import { Workspace } from 'modern-monaco'

// FS
import { InMemoryFileSystem } from './in-memory-file-system'

export function initMonacoWorkspace(name = 'MonacoWorkspace') {
  return new Workspace({
    name,
    customFS: new InMemoryFileSystem(),
  })
}
