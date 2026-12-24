// Usage: npm run bots -- [runs per check] [seed]
import { range, runChecks } from './checks.ts'

const runs = Number(process.argv[2] ?? 2000)
const seed = Number(process.argv[3] ?? 20261224)
if (!Number.isInteger(runs) || runs < 500 || !Number.isInteger(seed)) {
  console.error('Runs must be a whole number of at least 500, and seed a whole number.')
  process.exit(2)
}

const report = runChecks(runs, seed)
console.log(`${runs} simulated players per check, seed ${seed}. Ranges are 95%.\n`)

console.log('CHECKS')
for (const c of report.checks) {
  console.log(`  ${c.pass ? 'PASS' : 'FAIL'}  ${c.name.padEnd(37)} ${c.result.padEnd(29)} needs: ${c.bar}`)
}

console.log('\nRL PICKS AGAINST THE OTHERS, within each session')
for (const c of report.comparisons) {
  const sessions = c.sessionsNeeded > 999 ? 'over 999' : c.sessionsNeeded
  console.log(`  ${c.players.padEnd(27)} over ${c.over.padEnd(6)} ${range(c.gain)}   sessions to detect: ${sessions}`)
}

const { weakPreferences: weak } = report
console.log('\nPLAYERS WITH WEAK PREFERENCES (information only)')
console.log(`  Correct top trait by encounter 12: ${(100 * weak.topTraitBy12).toFixed(1)}%`)
console.log(`  Engagement gain over random: ${range(weak.gain)}`)

console.log('\nSWITCH, needing the new style to lead twice in a row (information only)')
console.log(`  Median ${report.switchMedian ?? '-'} encounters; never noticed in ${(100 * report.switchNeverNoticed).toFixed(1)}%`)

process.exit(report.checks.every((c) => c.pass) ? 0 : 1)
