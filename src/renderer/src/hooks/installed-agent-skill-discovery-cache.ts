import type { SkillDiscoveryResult } from '../../../shared/skills'

export const INSTALLED_AGENT_SKILL_DISCOVERY_CACHE_MAX = 256

let cachedDiscoveryByTarget = new Map<string, SkillDiscoveryResult>()

export function peekInstalledAgentSkillDiscoveryCache(key: string): SkillDiscoveryResult | null {
  return cachedDiscoveryByTarget.get(key) ?? null
}

export function readInstalledAgentSkillDiscoveryCache(key: string): SkillDiscoveryResult | null {
  const cached = peekInstalledAgentSkillDiscoveryCache(key)
  if (!cached) {
    return null
  }
  cachedDiscoveryByTarget.delete(key)
  cachedDiscoveryByTarget.set(key, cached)
  return cached
}

export function writeInstalledAgentSkillDiscoveryCache(
  key: string,
  result: SkillDiscoveryResult
): void {
  cachedDiscoveryByTarget.delete(key)
  cachedDiscoveryByTarget.set(key, result)
  // Why: project runtime keys include workspace/runtime identities, so long
  // sessions that cycle projects need bounded retained discovery results.
  while (cachedDiscoveryByTarget.size > INSTALLED_AGENT_SKILL_DISCOVERY_CACHE_MAX) {
    const oldest = cachedDiscoveryByTarget.keys().next().value
    if (oldest === undefined) {
      return
    }
    cachedDiscoveryByTarget.delete(oldest)
  }
}

export function clearInstalledAgentSkillDiscoveryCache(): void {
  cachedDiscoveryByTarget.clear()
}

export function resetInstalledAgentSkillDiscoveryCacheForTests(): void {
  cachedDiscoveryByTarget = new Map()
}
