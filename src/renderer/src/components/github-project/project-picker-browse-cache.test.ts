import { beforeEach, describe, expect, it } from 'vitest'
import type { GitHubProjectSummary } from '../../../../shared/github-project-types'
import {
  PROJECT_PICKER_BROWSE_CACHE_TTL_MS,
  _clearProjectPickerBrowseCacheForTest,
  _getProjectPickerBrowseCacheSizeForTest,
  getProjectPickerBrowseCacheEntry,
  rememberProjectPickerBrowseCacheEntry
} from './project-picker-browse-cache'

function project(scope: string): GitHubProjectSummary {
  return {
    id: `${scope}-project`,
    owner: scope,
    ownerType: 'organization',
    number: 1,
    title: `${scope} Roadmap`,
    url: `https://github.com/orgs/${scope}/projects/1`,
    source: 'viewer'
  }
}

describe('project-picker-browse-cache', () => {
  beforeEach(() => {
    _clearProjectPickerBrowseCacheForTest()
  })

  it('prunes expired runtime-scope entries on read', () => {
    rememberProjectPickerBrowseCacheEntry('runtime:old', { projects: [project('old')] }, 1_000)

    expect(
      getProjectPickerBrowseCacheEntry('runtime:old', 1_000 + PROJECT_PICKER_BROWSE_CACHE_TTL_MS)
    ).toBeNull()
    expect(_getProjectPickerBrowseCacheSizeForTest()).toBe(0)
  })

  it('caps runtime-scope entries while preserving recently reused scopes', () => {
    for (let index = 0; index < 32; index += 1) {
      rememberProjectPickerBrowseCacheEntry(
        `runtime:${index}`,
        { projects: [project(`runtime-${index}`)] },
        index
      )
    }

    expect(getProjectPickerBrowseCacheEntry('runtime:0', 40)).toMatchObject({
      projects: [expect.objectContaining({ owner: 'runtime-0' })]
    })

    rememberProjectPickerBrowseCacheEntry('runtime:32', { projects: [project('runtime-32')] }, 41)

    expect(_getProjectPickerBrowseCacheSizeForTest()).toBe(32)
    expect(getProjectPickerBrowseCacheEntry('runtime:0', 42)).toMatchObject({
      projects: [expect.objectContaining({ owner: 'runtime-0' })]
    })
    expect(getProjectPickerBrowseCacheEntry('runtime:1', 42)).toBeNull()
  })
})
