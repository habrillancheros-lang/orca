import { afterEach, describe, expect, it } from 'vitest'
import {
  _getSafeAutoForkSyncAttemptCountForTests,
  _hasSafeAutoForkSyncAttemptForTests,
  _pruneSafeAutoForkSyncAttemptsForTests,
  _recordSafeAutoForkSyncAttemptForTests,
  _resetSafeAutoForkSyncAttemptsForTests
} from './repos'

const SAFE_AUTO_FORK_SYNC_COOLDOWN_MS = 10 * 60 * 1000

describe('safe auto fork sync attempt cache', () => {
  afterEach(() => {
    _resetSafeAutoForkSyncAttemptsForTests()
  })

  it('drops completed attempts after the cooldown window', () => {
    const now = 1_000_000

    _recordSafeAutoForkSyncAttemptForTests('old', {
      attemptedAt: now - SAFE_AUTO_FORK_SYNC_COOLDOWN_MS
    })
    _recordSafeAutoForkSyncAttemptForTests('fresh', {
      attemptedAt: now - SAFE_AUTO_FORK_SYNC_COOLDOWN_MS + 1
    })

    _pruneSafeAutoForkSyncAttemptsForTests(now)

    expect(_hasSafeAutoForkSyncAttemptForTests('old')).toBe(false)
    expect(_hasSafeAutoForkSyncAttemptForTests('fresh')).toBe(true)
    expect(_getSafeAutoForkSyncAttemptCountForTests()).toBe(1)
  })

  it('caps completed attempts and keeps recently refreshed entries', () => {
    for (let i = 0; i < 2048; i += 1) {
      _recordSafeAutoForkSyncAttemptForTests(`repo-${i}`, { attemptedAt: i })
    }

    _recordSafeAutoForkSyncAttemptForTests('repo-0', { attemptedAt: 2048 })
    _recordSafeAutoForkSyncAttemptForTests('repo-2048', { attemptedAt: 2049 })

    expect(_getSafeAutoForkSyncAttemptCountForTests()).toBe(2048)
    expect(_hasSafeAutoForkSyncAttemptForTests('repo-0')).toBe(true)
    expect(_hasSafeAutoForkSyncAttemptForTests('repo-1')).toBe(false)
    expect(_hasSafeAutoForkSyncAttemptForTests('repo-2048')).toBe(true)
  })
})
