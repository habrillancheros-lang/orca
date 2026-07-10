import { startSpan } from '../observability/tracer'

// Why: a timer that fires N ms late proves the main thread was blocked for N ms.
// This is the always-on counterpart to main-thread-churn-probe, which measures
// the same thing at 25ms but only under ORCA_MAIN_THREAD_DIAGNOSTICS and only
// to stderr — unreachable for a packaged user staring at a beachball.
const TICK_MS = 1_000

// Why: 1s of block time is a freeze, not jank. A coarse tick misses most
// sub-second stalls (it only samples them ~gap/TICK_MS of the time), which is
// the deliberate trade: idle wakeups stay negligible (issue #7983 was an
// idle-churn regression) and every multi-second beachball is still caught.
const STALL_THRESHOLD_MS = 1_000

let timer: ReturnType<typeof setInterval> | null = null

/**
 * Emit a `main-thread.stall` span whenever the main thread blocks for >=1s.
 *
 * No-op while the observability sink is unset — `startSpan` returns `noopSpan`
 * once the consent gates in `observability/index.ts` decline, so this needs no
 * gate of its own.
 *
 * Attribution is deliberately left out of the span: the `git.exec` spans that
 * overlap the stall window are already in the same trace file, timestamped.
 */
export function startMainThreadStallDetector(): void {
  if (timer) {
    return
  }
  let last = performance.now()
  timer = setInterval(() => {
    const now = performance.now()
    const gapMs = now - last - TICK_MS
    last = now
    if (gapMs < STALL_THRESHOLD_MS) {
      return
    }
    startSpan('main-thread.stall', {
      attributes: { gapMs: Math.round(gapMs), tickMs: TICK_MS }
    }).end()
  }, TICK_MS)
  timer.unref?.()
}

export function stopMainThreadStallDetector(): void {
  if (!timer) {
    return
  }
  clearInterval(timer)
  timer = null
}
