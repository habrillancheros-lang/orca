import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearRuntimeCompatibilityCacheForTests,
  markRuntimeEnvironmentCompatible
} from './runtime-rpc-client'
import {
  hasRemoteProviderAccountOwner,
  listProviderAccounts,
  removeCodexProviderAccount,
  selectClaudeProviderAccount,
  selectCodexProviderAccount
} from './runtime-provider-accounts-client'

const claudeList = vi.fn()
const claudeSelect = vi.fn()
const codexList = vi.fn()
const codexSelect = vi.fn()
const codexRemove = vi.fn()
const runtimeEnvironmentCall = vi.fn()

const claudeState = {
  accounts: [],
  activeAccountId: null,
  activeAccountIdsByRuntime: { host: null, wsl: {} }
}
const codexState = {
  accounts: [],
  activeAccountId: null,
  activeAccountIdsByRuntime: { host: null, wsl: {} }
}

beforeEach(() => {
  clearRuntimeCompatibilityCacheForTests()
  claudeList.mockReset().mockResolvedValue(claudeState)
  claudeSelect.mockReset().mockResolvedValue(claudeState)
  codexList.mockReset().mockResolvedValue(codexState)
  codexSelect.mockReset().mockResolvedValue(codexState)
  codexRemove.mockReset().mockResolvedValue(codexState)
  runtimeEnvironmentCall.mockReset()
  vi.stubGlobal('window', {
    api: {
      claudeAccounts: { list: claudeList, select: claudeSelect },
      codexAccounts: { list: codexList, select: codexSelect, remove: codexRemove },
      runtimeEnvironments: { call: runtimeEnvironmentCall }
    }
  })
})

describe('runtime provider accounts client', () => {
  it('uses the desktop account services without an active remote runtime', async () => {
    await expect(listProviderAccounts({ activeRuntimeEnvironmentId: null })).resolves.toEqual({
      claude: claudeState,
      codex: codexState,
      rateLimits: null
    })
    await selectCodexProviderAccount(
      { activeRuntimeEnvironmentId: null },
      { accountId: 'codex-1', runtime: 'wsl', wslDistro: 'Ubuntu' }
    )

    expect(codexSelect).toHaveBeenCalledWith({
      accountId: 'codex-1',
      runtime: 'wsl',
      wslDistro: 'Ubuntu'
    })
    expect(runtimeEnvironmentCall).not.toHaveBeenCalled()
  })

  it('routes list, select, and remove through the active runtime environment', async () => {
    markRuntimeEnvironmentCompatible('env-1')
    runtimeEnvironmentCall.mockImplementation(({ method }: { method: string }) => {
      const result =
        method === 'accounts.list'
          ? { claude: claudeState, codex: codexState, rateLimits: { codex: null } }
          : method === 'accounts.selectClaude'
            ? claudeState
            : codexState
      return Promise.resolve({
        id: method,
        ok: true,
        result,
        _meta: { runtimeId: 'remote-runtime' }
      })
    })
    const settings = { activeRuntimeEnvironmentId: 'env-1' }

    await listProviderAccounts(settings)
    await selectClaudeProviderAccount(settings, { accountId: null, runtime: 'host' })
    await selectCodexProviderAccount(settings, { accountId: 'codex-1', runtime: 'host' })
    await removeCodexProviderAccount(settings, 'codex-2')

    expect(runtimeEnvironmentCall.mock.calls.map((call) => call[0])).toEqual([
      { selector: 'env-1', method: 'accounts.list', params: undefined, timeoutMs: undefined },
      {
        selector: 'env-1',
        method: 'accounts.selectClaude',
        params: { accountId: null },
        timeoutMs: undefined
      },
      {
        selector: 'env-1',
        method: 'accounts.selectCodex',
        params: { accountId: 'codex-1' },
        timeoutMs: undefined
      },
      {
        selector: 'env-1',
        method: 'accounts.removeCodex',
        params: { accountId: 'codex-2' },
        timeoutMs: undefined
      }
    ])
    expect(claudeList).not.toHaveBeenCalled()
    expect(codexList).not.toHaveBeenCalled()
    expect(codexSelect).not.toHaveBeenCalled()
    expect(codexRemove).not.toHaveBeenCalled()
  })

  it('detects whether account state is owned by a remote runtime', () => {
    expect(hasRemoteProviderAccountOwner({ activeRuntimeEnvironmentId: null })).toBe(false)
    expect(hasRemoteProviderAccountOwner({ activeRuntimeEnvironmentId: ' env-1 ' })).toBe(true)
  })
})
