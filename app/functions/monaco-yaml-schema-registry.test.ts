import { describe, expect, it, vi } from 'vite-plus/test'
import { createMonacoYamlSchemaRegistry } from './monaco-yaml-schema-registry'

describe('Monaco YAML schema associations', () => {
  it('updates one model while retaining other open models and their schema URIs', () => {
    const publish = vi.fn()
    const register = createMonacoYamlSchemaRegistry(publish)
    const a = 'file:///a/source.yaml'
    const b = 'file:///b/source.yaml'
    const releaseA = register(a, { title: 'A' })
    const releaseB = register(b, { title: 'B' })
    const [first, second] = publish.mock.lastCall![0]
    expect(first.fileMatch).toEqual([a])
    expect(second.fileMatch).toEqual([b])
    expect(first.uri).not.toBe(second.uri)

    const releaseNew = register(a, { title: 'new A' })
    releaseA()
    expect(publish.mock.lastCall![0]).toEqual([{ ...first, schema: { title: 'new A' } }, second])
    releaseNew()
    expect(publish.mock.lastCall![0]).toEqual([second])
    releaseB()
    expect(publish.mock.lastCall![0]).toEqual([])
  })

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
