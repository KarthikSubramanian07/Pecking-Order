import { describe, expect, it } from 'vitest'
import { boardPath, parseRoute } from './router'

describe('router', () => {
  it('parses board and home routes', () => {
    expect(parseRoute('/')).toEqual({ name: 'home' })
    expect(parseRoute('/b/b_abc123')).toEqual({ name: 'board', id: 'b_abc123' })
    expect(parseRoute('/b/b_abc123/')).toEqual({ name: 'board', id: 'b_abc123' })
    expect(parseRoute('/b/../etc')).toEqual({ name: 'home' })
    expect(parseRoute('/b/<script>')).toEqual({ name: 'home' })
  })
  it('reserves only the share fragment on the home path for read-only boards', () => {
    expect(parseRoute('/', '#share=abc-_')).toEqual({ name: 'shared', payload: 'abc-_' })
    expect(parseRoute('/', '#main')).toEqual({ name: 'home' })
    expect(parseRoute('/b/local', '#share=abc')).toEqual({ name: 'board', id: 'local' })
  })
  it('builds board paths', () => {
    expect(boardPath('b_x')).toBe('/b/b_x')
  })
})
