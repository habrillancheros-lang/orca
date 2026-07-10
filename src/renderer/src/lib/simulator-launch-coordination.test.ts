import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EmulatorStreamInfo } from '@/components/emulator-pane/emulator-pane-types'
import {
  consumePrelaunchedSimulatorSession,
  rememberPrelaunchedSimulatorSession,
  resetSimulatorLaunchCoordinationForTests
} from './simulator-launch-coordination'

function streamInfo(id: string): EmulatorStreamInfo {
  return {
    deviceUdid: id,
    streamUrl: `http://127.0.0.1:3100/${id}/stream.mjpeg`,
    wsUrl: `ws://127.0.0.1:3100/${id}/ws`
  }
}

describe('simulator-launch-coordination', () => {
  beforeEach(() => {
    resetSimulatorLaunchCoordinationForTests()
    vi.useFakeTimers()
    vi.setSystemTime(1_000)
  })

  afterEach(() => {
    resetSimulatorLaunchCoordinationForTests()
    vi.useRealTimers()
  })

  it('expires stale prelaunched simulator sessions that were never consumed', () => {
    rememberPrelaunchedSimulatorSession('wt-old', streamInfo('device-old'))

    vi.setSystemTime(31_000)

    expect(consumePrelaunchedSimulatorSession('wt-old')).toBeNull()
  })

  it('caps prelaunched simulator sessions by oldest worktree key', () => {
    for (let index = 0; index < 16; index += 1) {
      vi.setSystemTime(1_000 + index)
      rememberPrelaunchedSimulatorSession(`wt-${index}`, streamInfo(`device-${index}`))
    }

    vi.setSystemTime(2_000)
    rememberPrelaunchedSimulatorSession('wt-16', streamInfo('device-16'))

    expect(consumePrelaunchedSimulatorSession('wt-0')).toBeNull()
    expect(consumePrelaunchedSimulatorSession('wt-1')).toMatchObject({
      deviceUdid: 'device-1'
    })
    expect(consumePrelaunchedSimulatorSession('wt-16')).toMatchObject({
      deviceUdid: 'device-16'
    })
  })
})
