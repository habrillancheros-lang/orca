import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ProviderRateLimits } from '../../../../shared/rate-limit-types'

vi.mock('@/i18n/i18n', () => ({
  i18n: { language: 'en' },
  translate: (_key: string, fallback: string) => fallback
}))

vi.mock('@/lib/agent-catalog', () => ({
  AgentIcon: () => null
}))

const { storeState } = vi.hoisted(() => ({
  storeState: { usageShowUsed: false } as { usageShowUsed: boolean }
}))

vi.mock('../../store', () => {
  const useAppStore = Object.assign(
    (selector: (state: typeof storeState) => unknown) => selector(storeState),
    { getState: () => storeState }
  )
  return { useAppStore }
})

function claudeLimits(): ProviderRateLimits {
  return {
    provider: 'claude',
    session: {
      usedPercent: 32,
      windowMinutes: 300,
      resetsAt: null,
      resetDescription: null
    },
    weekly: {
      usedPercent: 16,
      windowMinutes: 10080,
      resetsAt: null,
      resetDescription: null
    },
    fableWeekly: {
      usedPercent: 42,
      windowMinutes: 10080,
      resetsAt: null,
      resetDescription: null
    },
    updatedAt: Date.now(),
    error: null,
    status: 'ok'
  }
}

describe('InlineUsageBars', () => {
  it('renders Claude Fable usage in inactive account preview rows', async () => {
    const { InlineUsageBars } = await import('./StatusBar')

    const markup = renderToStaticMarkup(
      <InlineUsageBars limits={claudeLimits()} isFetching={false} />
    )

    expect(markup).toContain('68% 5h')
    expect(markup).toContain('84% wk')
    expect(markup).toContain('58% Fable')
  })

  it('renders Claude usage as percent used when usageShowUsed is enabled', async () => {
    // Deferred import mirrors the sibling test so the vi.mock hoisting lands
    // above the StatusBar module graph. usageShowUsed is toggled through the
    // mocked store's mutable state: zustand v5's useStore reads getInitialState
    // for the server snapshot renderToStaticMarkup uses, so a live setState
    // would never reach the render — the mock is the only way to exercise the
    // flag under static markup.
    const { InlineUsageBars } = await import('./StatusBar')

    storeState.usageShowUsed = true
    try {
      const markup = renderToStaticMarkup(
        <InlineUsageBars limits={claudeLimits()} isFetching={false} />
      )

      expect(markup).toContain('32% 5h')
      expect(markup).toContain('16% wk')
      expect(markup).toContain('42% Fable')
    } finally {
      // Reset so the default-mode test stays order-independent.
      storeState.usageShowUsed = false
    }
  })
})
