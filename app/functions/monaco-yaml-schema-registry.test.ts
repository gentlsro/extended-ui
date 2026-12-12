import { describe, expect, it, vi } from 'vitest'
import { createMonacoYamlSchemaRegistry } from './monaco-yaml-schema-registry'

describe('monaco YAML schema associations', () => {
  it('restores the other open editor when the latest editor of a shared URI closes', () => {
    const publish = vi.fn()
    const register = createMonacoYamlSchemaRegistry(publish)
    register('file:///shared.yaml', { title: 'first' })
    const original = publish.mock.lastCall![0]
    const close = register('file:///shared.yaml', { title: 'second' })
    close()
    expect(publish.mock.lastCall![0]).toEqual(original)
  })
})
