import { describe, expect, it } from 'bun:test'

import { isNodeBuiltinTypesRequest } from '../app/functions/monaco-type-acquisition.client'

describe('Monaco type acquisition', () => {
  it('skips invalid DefinitelyTyped lookups for Node built-ins', () => {
    expect(isNodeBuiltinTypesRequest(
      'https://data.jsdelivr.com/v1/package/resolve/npm/@types/stream@latest',
    )).toBe(true)
    expect(isNodeBuiltinTypesRequest(
      'https://data.jsdelivr.com/v1/package/resolve/npm/@types/readline@latest',
    )).toBe(true)
  })

  it('keeps real npm and DefinitelyTyped package requests', () => {
    expect(isNodeBuiltinTypesRequest(
      'https://data.jsdelivr.com/v1/package/resolve/npm/@types/node@latest',
    )).toBe(false)
    expect(isNodeBuiltinTypesRequest(
      'https://data.jsdelivr.com/v1/package/npm/ofetch@1.5.1/flat',
    )).toBe(false)
  })
})
