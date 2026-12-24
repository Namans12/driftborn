import {
  ENOUGH_FOR_RANGE, ENOUGH_SESSIONS, answers, averageFor, compare, leftOutBecause, median, noticedAfter, realTimes,
  type Comparison,
} from '../play/analysis.ts'
import { sceneOf } from '../play/content.ts'
import { importFile, loadFinished, toFile, type SavedSession } from '../play/save.ts'
import { relicCanvas } from '../ui/relic.ts'
import { SOURCE_NAME, TRAIT_NAME, describe, gainChart, sessionChart } from './charts.ts'
import { el, signed } from './dom.ts'

const page = document.querySelector<HTMLElement>('#page')!
let notice = ''
let selected = location.hash.slice(1)

const when = (s: SavedSession) =>
  new Date(s.startedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const character = (s: SavedSession) => (s.session.character === 'knight' ? 'Knight' : 'Healer')
const mode = (s: SavedSession) => (s.session.mode === 'switch' ? 'Switch test' : 'Natural')
const label = (s: SavedSession) => `${when(s)}, ${character(s)}, ${mode(s)}`
const fixed = (v: number | null) => (v === null ? '–' : v.toFixed(2))
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function table(head: string[], rows: (string | Node)[][], numeric: number[] = []): HTMLElement {
  const cell = (tag: 'th' | 'td', content: string | Node, i: number) =>
    el(tag, numeric.includes(i) ? { class: 'num' } : {}, content)
  return el('div', { class: 'scroll' }, el('table', {},
    el('thead', {}, el('tr', {}, ...head.map((h, i) => cell('th', h, i)))),
    el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c, i) => cell('td', c, i)))))))
}

function download(sessions: SavedSession[]): void {
  const url = URL.createObjectURL(new Blob([toFile(sessions)], { type: 'application/json' }))
  el('a', { href: url, download: `driftborn-${plural(sessions.length, 'session').replace(' ', '-')}.json` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function takeFiles(files: FileList): Promise<void> {
  const parts: string[] = []
  for (const file of files) {
    const result = importFile(localStorage, await file.text())
    if (!result) parts.push(`${file.name} is not a Driftborn session file.`)
    else if (!result.saved) parts.push(`${file.name} could not be saved. This browser's storage may be full.`)
    else {
      parts.push(`${file.name}: added ${plural(result.added, 'session')}.`)
      if (result.known) parts.push(`${result.known} already here.`)
      if (result.rejected) parts.push(`${result.rejected} left out because unfinished or damaged.`)
    }
  }
  notice = parts.join(' ')
  draw()
}

function verdictText([random, menu]: Comparison[], count: number): string {
  if (random.verdict === 'too early') {
    return count === 0 ? 'No sessions to compare yet' : `Too early to tell: ${count} of ${ENOUGH_SESSIONS} sessions`
  }
  const say = (c: Comparison, other: string) =>
    `${{ better: 'beat', worse: 'did worse than', 'no clear difference': 'show no clear difference from', 'too early': '' }[c.verdict]} ${other}`
  return `The RL's picks ${say(random, 'random picks')} and ${say(menu, 'the fixed menu')}`
}

function overall(all: SavedSession[]): HTMLElement[] {
  const counted = all.filter((s) => !leftOutBecause(s))
  const comparisons = [compare(counted, 'random'), compare(counted, 'fixed')]
  const switches = all.filter((s) => s.session.mode === 'switch')
  const noticed = switches.map(noticedAfter).filter((n) => n !== null)

  const strict = answers(all, true)
  const loose = answers(all, false)
  const answerRow = (name: string, a: typeof strict) =>
    [name, `${fixed(a.yes.average)} (${a.yes.count})`, `${fixed(a.no.average)} (${a.no.count})`]

  return [
    el('h2', {}, 'Is the RL working?'),
    el('div', { class: 'card' },
      el('p', { class: 'verdict' }, verdictText(comparisons, counted.length)),
      el('p', { class: 'dim' },
        `Each dot is one session: average engagement on the RL's picks, minus the other picks. ${counted.length >= ENOUGH_FOR_RANGE
          ? 'The large dot is the average, and its line is the 95% range.' : 'The large dot is the average.'}`),
      counted.length > 0 && gainChart(comparisons, counted.map(label)),
      el('p', { class: 'dim' }, 'Several sessions by the same person count as separate here, which makes the result look more certain than it is.'),
      el('h3', {}, 'Does it notice a change of style?'),
      el('p', {}, switches.length
        ? `Noticed in ${noticed.length} of ${plural(switches.length, 'Switch test')}${noticed.length ? `, after ${median(noticed)} encounters (median)` : ''}.`
        : 'No Switch tests yet.')),
    el('div', { class: 'pair' },
      el('div', { class: 'card' },
        el('h3', {}, 'Does the score match what players say?'),
        el('p', { class: 'dim' }, 'Average engagement by answer, with the number of answers. "Yes" should be clearly higher.'),
        table(['Natural sessions', 'Said yes', 'Said no'], [
          answerRow('All encounters', loose), answerRow('Only ones they tried', strict),
        ], [1, 2])),
      el('div', { class: 'card' },
        el('h3', {}, 'Are the normal times right?'),
        el('p', { class: 'dim' }, 'If a real time is far from the assumed one, the score is unfair to that action.'),
        table(['Action', 'Finished', 'Real (median)', 'Assumed'], realTimes(all).map((t) => [
          TRAIT_NAME[t.trait], String(t.count), t.median === null ? '–' : `${t.median.toFixed(1)}s`, t.assumed === null ? '–' : `${t.assumed.toFixed(0)}s`,
        ]), [1, 2, 3]))),
  ]
}

function oneSession(all: SavedSession[]): HTMLElement[] {
  const s = all.find((s) => s.id === selected) ?? all[0]
  const picker = el('select', { 'aria-label': 'Session' }, ...all.map((o) => {
    const option = el('option', { value: o.id }, label(o))
    option.selected = o === s
    return option
  }))
  picker.onchange = () => { selected = picker.value; history.replaceState(null, '', `#${selected}`); draw() }
  const exportOne = el('button', {}, 'Export this session')
  exportOne.onclick = () => download([s])

  const reason = leftOutBecause(s)
  const lines = [reason ? `Not in the comparison: ${reason.toLowerCase()}.` : 'Counts in the comparison.']
  if (s.session.mode === 'switch') {
    const n = noticedAfter(s)
    lines.push(n === null ? 'The RL did not notice the switch.' : `The RL noticed the switch after ${plural(n, 'encounter')}.`)
  }

  return [
    el('h2', {}, 'One session'),
    el('div', { class: 'row' }, picker, exportOne),
    s.relic && el('div', { class: 'card keepsake' }, relicCanvas(s.relic),
      el('div', {}, el('h3', {}, s.relic.name), el('p', { class: 'dim' }, s.relic.line))),
    el('div', { class: 'card' },
      el('p', {}, lines.join(' ')),
      el('h3', {}, 'What the RL believed, and how engaged the player was'),
      el('p', { class: 'dim' }, 'Bars show engagement from 0 to 1, in a row for whoever picked the encounter. A short grey bar means the player walked past.'),
      sessionChart(s),
      el('details', {}, el('summary', {}, 'Show as a table'),
        table(['', 'Encounter', 'Picked by', 'What the player did', 'Liked', 'Engagement', ...Object.values(TRAIT_NAME)],
          s.session.records.map((r) => [
            String(r.index + 1), sceneOf(r.encounterId, r.telling).title, SOURCE_NAME[r.source], describe(r),
            r.outcome.liked === undefined ? '–' : r.outcome.liked ? 'Yes' : 'No', r.score.toFixed(2),
            ...r.belief.slice(0, 4).map((v) => signed(v)),
          ]), [0, 5, 6, 7, 8, 9]))),
  ].filter((e) => !!e)
}

function everySession(all: SavedSession[]): HTMLElement[] {
  return [
    el('h2', {}, 'All sessions'),
    el('div', { class: 'card' }, table(
      ['Started', 'Character', 'Mode', 'RL', 'Fixed menu', 'Random', 'Ended as', 'In the comparison'],
      all.map((s) => [
        when(s), character(s), mode(s),
        fixed(averageFor(s, 'rl')), fixed(averageFor(s, 'fixed')), fixed(averageFor(s, 'random')),
        TRAIT_NAME[s.session.records.at(-1)!.top], leftOutBecause(s) ?? 'Yes',
      ]), [3, 4, 5])),
  ]
}

function draw(): void {
  const all = loadFinished(localStorage)
    .filter((s) => s.session.records.length)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))

  const input = el('input', { type: 'file', accept: '.json,application/json', multiple: '', hidden: '' })
  input.onchange = () => { if (input.files?.length) void takeFiles(input.files) }
  const importButton = el('button', {}, 'Import sessions')
  importButton.onclick = () => input.click()
  const exportAll = el('button', all.length ? {} : { disabled: '' }, 'Export all')
  exportAll.onclick = () => download(all)

  page.replaceChildren(
    el('header', {}, el('h1', {}, 'Driftborn results'),
      el('div', { class: 'row' }, importButton, input, exportAll, el('a', { class: 'button', href: 'play.html' }, 'Back to the game'))),
    el('p', { class: 'dim', role: 'status' }, notice),
    ...(all.length
      ? [...overall(all), ...oneSession(all), ...everySession(all)]
      : [el('div', { class: 'card' },
          el('p', { class: 'verdict' }, 'No finished sessions yet'),
          el('p', { class: 'dim' }, 'Play a session to the end, or import a file from another tester. Sessions are only saved in the browser they were played in.'))]),
  )
}

draw()
