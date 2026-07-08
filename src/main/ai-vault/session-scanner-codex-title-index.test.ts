import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  _getCodexSessionIndexTitleCacheSizeForTest,
  _hasCodexSessionIndexTitleCacheEntryForTest,
  readCodexSessionIndexTitle,
  resetCodexSessionIndexTitleCacheForTests
} from './session-scanner-codex-title-index'

const CACHE_LIMIT = 64

let tempRoots: string[] = []

afterEach(async () => {
  resetCodexSessionIndexTitleCacheForTests()
  await Promise.all(tempRoots.map((root) => rm(root, { recursive: true, force: true })))
  tempRoots = []
})

async function createCodexHome(index: number): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'orca-codex-title-index-'))
  tempRoots.push(root)
  const codexHome = join(root, `codex-home-${index}`)
  await mkdir(join(codexHome, 'sessions'), { recursive: true })
  await writeFile(
    join(codexHome, 'session_index.jsonl'),
    `${JSON.stringify({ id: `session-${index}`, thread_name: `Title ${index}` })}\n`
  )
  return codexHome
}

async function readTitle(codexHome: string, index: number): Promise<string | null> {
  return readCodexSessionIndexTitle(
    join(codexHome, 'sessions', `session-${index}.jsonl`),
    codexHome,
    `session-${index}`
  )
}

describe('codex session index title cache', () => {
  it('caps cached title indexes by Codex home', async () => {
    const homes: string[] = []

    for (let index = 0; index < CACHE_LIMIT + 1; index++) {
      const codexHome = await createCodexHome(index)
      homes.push(codexHome)
      expect(await readTitle(codexHome, index)).toBe(`Title ${index}`)
    }

    expect(_getCodexSessionIndexTitleCacheSizeForTest()).toBe(CACHE_LIMIT)
    expect(_hasCodexSessionIndexTitleCacheEntryForTest(homes[0])).toBe(false)
    expect(_hasCodexSessionIndexTitleCacheEntryForTest(homes[CACHE_LIMIT])).toBe(true)
  })

  it('refreshes cache recency when an existing Codex home is reused', async () => {
    const homes: string[] = []
    for (let index = 0; index < CACHE_LIMIT; index++) {
      const codexHome = await createCodexHome(index)
      homes.push(codexHome)
      await readTitle(codexHome, index)
    }

    await readTitle(homes[0], 0)
    const extraHome = await createCodexHome(CACHE_LIMIT)
    await readTitle(extraHome, CACHE_LIMIT)

    expect(_getCodexSessionIndexTitleCacheSizeForTest()).toBe(CACHE_LIMIT)
    expect(_hasCodexSessionIndexTitleCacheEntryForTest(homes[0])).toBe(true)
    expect(_hasCodexSessionIndexTitleCacheEntryForTest(homes[1])).toBe(false)
  })
})
