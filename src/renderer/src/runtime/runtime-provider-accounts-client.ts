import type {
  ClaudeRateLimitAccountsState,
  CodexRateLimitAccountsState,
  GlobalSettings
} from '../../../shared/types'
import type { RateLimitState } from '../../../shared/rate-limit-types'
import type { RuntimeRpcResponse } from '../../../shared/runtime-rpc-envelope'
import { callRuntimeRpc, getActiveRuntimeTarget, RuntimeRpcCallError } from './runtime-rpc-client'

export type ProviderAccountsSnapshot = {
  claude: ClaudeRateLimitAccountsState
  codex: CodexRateLimitAccountsState
  rateLimits: RateLimitState | null
}

type ProviderAccountSelection = {
  accountId: string | null
  runtime: 'host' | 'wsl'
  wslDistro?: string | null
}

type ProviderAccountsSubscriptionMessage = {
  type: 'ready' | 'snapshot' | 'end'
  snapshot?: ProviderAccountsSnapshot
}

const REMOTE_ACCOUNTS_SUBSCRIBE_TIMEOUT_MS = 15_000

async function getRemoteProviderAccountsSnapshot(
  environmentId: string
): Promise<ProviderAccountsSnapshot> {
  return await new Promise((resolve, reject) => {
    let settled = false
    let unsubscribe: (() => void) | null = null
    const timeout = window.setTimeout(() => {
      finish(() => reject(new Error('Timed out waiting for remote provider accounts.')))
    }, REMOTE_ACCOUNTS_SUBSCRIBE_TIMEOUT_MS)

    const finish = (settle: () => void): void => {
      if (settled) {
        return
      }
      settled = true
      window.clearTimeout(timeout)
      unsubscribe?.()
      settle()
    }

    void window.api.runtimeEnvironments
      .subscribe(
        {
          selector: environmentId,
          method: 'accounts.subscribe',
          timeoutMs: REMOTE_ACCOUNTS_SUBSCRIBE_TIMEOUT_MS
        },
        {
          onResponse: (response) => {
            const typedResponse =
              response as RuntimeRpcResponse<ProviderAccountsSubscriptionMessage>
            if (typedResponse.ok === false) {
              finish(() => reject(new RuntimeRpcCallError(typedResponse)))
              return
            }
            const message = typedResponse.result
            if ((message.type === 'ready' || message.type === 'snapshot') && message.snapshot) {
              finish(() => resolve(message.snapshot as ProviderAccountsSnapshot))
            }
          },
          onError: (error) => finish(() => reject(new Error(error.message))),
          onClose: () =>
            finish(() => reject(new Error('Remote provider account subscription closed.')))
        }
      )
      .then((handle) => {
        unsubscribe = handle.unsubscribe
        if (settled) {
          unsubscribe()
        }
      })
      .catch((error: unknown) => finish(() => reject(error)))
  })
}

export function hasRemoteProviderAccountOwner(
  settings: Pick<GlobalSettings, 'activeRuntimeEnvironmentId'> | null | undefined
): boolean {
  return getActiveRuntimeTarget(settings).kind === 'environment'
}

export async function listProviderAccounts(
  settings: Pick<GlobalSettings, 'activeRuntimeEnvironmentId'> | null | undefined
): Promise<ProviderAccountsSnapshot> {
  const target = getActiveRuntimeTarget(settings)
  if (target.kind === 'environment') {
    return getRemoteProviderAccountsSnapshot(target.environmentId)
  }

  const [claude, codex] = await Promise.all([
    window.api.claudeAccounts.list(),
    window.api.codexAccounts.list()
  ])
  return { claude, codex, rateLimits: null }
}

export async function selectClaudeProviderAccount(
  settings: Pick<GlobalSettings, 'activeRuntimeEnvironmentId'> | null | undefined,
  selection: ProviderAccountSelection
): Promise<ClaudeRateLimitAccountsState> {
  const target = getActiveRuntimeTarget(settings)
  if (target.kind === 'environment') {
    return callRuntimeRpc<ClaudeRateLimitAccountsState>(target, 'accounts.selectClaude', {
      accountId: selection.accountId
    })
  }
  return window.api.claudeAccounts.select(selection)
}

export async function selectCodexProviderAccount(
  settings: Pick<GlobalSettings, 'activeRuntimeEnvironmentId'> | null | undefined,
  selection: ProviderAccountSelection
): Promise<CodexRateLimitAccountsState> {
  const target = getActiveRuntimeTarget(settings)
  if (target.kind === 'environment') {
    return callRuntimeRpc<CodexRateLimitAccountsState>(target, 'accounts.selectCodex', {
      accountId: selection.accountId
    })
  }
  return window.api.codexAccounts.select(selection)
}

export async function removeClaudeProviderAccount(
  settings: Pick<GlobalSettings, 'activeRuntimeEnvironmentId'> | null | undefined,
  accountId: string
): Promise<ClaudeRateLimitAccountsState> {
  const target = getActiveRuntimeTarget(settings)
  if (target.kind === 'environment') {
    return callRuntimeRpc<ClaudeRateLimitAccountsState>(target, 'accounts.removeClaude', {
      accountId
    })
  }
  return window.api.claudeAccounts.remove({ accountId })
}

export async function removeCodexProviderAccount(
  settings: Pick<GlobalSettings, 'activeRuntimeEnvironmentId'> | null | undefined,
  accountId: string
): Promise<CodexRateLimitAccountsState> {
  const target = getActiveRuntimeTarget(settings)
  if (target.kind === 'environment') {
    return callRuntimeRpc<CodexRateLimitAccountsState>(target, 'accounts.removeCodex', {
      accountId
    })
  }
  return window.api.codexAccounts.remove({ accountId })
}
