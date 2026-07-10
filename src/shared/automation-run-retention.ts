import type { AutomationRun } from './automations-types'

export const MAX_AUTOMATION_RUNS_PER_AUTOMATION = 100

// Why: automationRuns was the only durable collection without retention, yet
// the whole state blob is re-serialized and rewritten on every save. A
// minute-cadence automation appended ~5.6 MB/day of dead `skipped_precheck`
// rows, so each flush() got permanently slower (28.5 MB → 210 ms blocked).
export function pruneAutomationRuns(
  runs: readonly AutomationRun[],
  maxPerAutomation: number = MAX_AUTOMATION_RUNS_PER_AUTOMATION
): AutomationRun[] {
  if (maxPerAutomation <= 0) {
    return []
  }
  if (runs.length <= maxPerAutomation) {
    return [...runs]
  }

  const byAutomation = new Map<string, AutomationRun[]>()
  for (const run of runs) {
    const existing = byAutomation.get(run.automationId)
    if (existing) {
      existing.push(run)
    } else {
      byAutomation.set(run.automationId, [run])
    }
  }

  const kept = new Set<string>()
  for (const automationRuns of byAutomation.values()) {
    if (automationRuns.length <= maxPerAutomation) {
      for (const run of automationRuns) {
        kept.add(run.id)
      }
      continue
    }
    // Why: `createdAt` is the append time; `scheduledFor` breaks ties so runs
    // minted in the same millisecond drop in a stable, reproducible order.
    const newestFirst = [...automationRuns].sort(
      (a, b) => b.createdAt - a.createdAt || b.scheduledFor - a.scheduledFor
    )
    for (const run of newestFirst.slice(0, maxPerAutomation)) {
      kept.add(run.id)
    }
  }

  // Survivors keep their original append order — callers index by position.
  return runs.filter((run) => kept.has(run.id))
}

/**
 * Stamp `runNumber` onto legacy runs that predate the field, using their append
 * position within their automation. Must run before {@link pruneAutomationRuns}
 * so the surviving runs carry their true numbers and numbering never restarts.
 */
export function backfillAutomationRunNumbers(runs: readonly AutomationRun[]): AutomationRun[] {
  const seenPerAutomation = new Map<string, number>()
  return runs.map((run) => {
    const position = (seenPerAutomation.get(run.automationId) ?? 0) + 1
    seenPerAutomation.set(run.automationId, position)
    return run.runNumber === undefined ? { ...run, runNumber: position } : run
  })
}

/** Next run number for one automation, given only the runs still retained. */
export function nextAutomationRunNumber(runsForAutomation: readonly AutomationRun[]): number {
  let highest = 0
  for (const run of runsForAutomation) {
    if (run.runNumber !== undefined && run.runNumber > highest) {
      highest = run.runNumber
    }
  }
  return Math.max(highest, runsForAutomation.length) + 1
}
