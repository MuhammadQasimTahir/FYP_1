import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'

import { useHistoryStore } from '../src/features/history/store'
import { server } from './msw/server'

// jsdom lacks a few browser APIs the UI libraries use.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }),
})

class NoopObserver {
  observe() {
    return undefined
  }
  unobserve() {
    return undefined
  }
  disconnect() {
    return undefined
  }
  takeRecords() {
    return []
  }
}
vi.stubGlobal('ResizeObserver', NoopObserver)
vi.stubGlobal('IntersectionObserver', NoopObserver)
window.scrollTo = () => undefined
Element.prototype.scrollIntoView = () => undefined

beforeAll(() => {
  // MSW 3 calls requests and WebSocket connections "frames": any call with no mock fails the test.
  server.listen({ onUnhandledFrame: 'error' })
})
afterEach(() => {
  server.resetHandlers()
  cleanup()
  localStorage.clear()
  useHistoryStore.setState({ entries: [] })
})
afterAll(() => {
  server.close()
})
