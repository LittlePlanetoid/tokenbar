import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

const measured = atom({ plugin: 'tokenbar', key: 'measured' } as const, 0)

// 1534000 → 1.5M, 84321 → 84k, 999 → 999
const tokens = (n: number) => (n >= 1e6 ? `${Math.floor(n / 1e5) / 10}M` : n >= 1e3 ? `${Math.floor(n / 1e3)}k` : `${n}`)

// 8040 → 2h14m, 300 → 5m, a negative time → 0m
const duration = (s: number) => {
  const h = Math.floor(Math.max(0, s) / 3600)
  const m = Math.floor((Math.max(0, s) % 3600) / 60)
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}m` : `${m}m`
}

// 42 → ▓▓▓▓░░░░░░ 42%: the filled cells orange, the rest dim
const context = (percent: number) => {
  const p = Math.min(100, Math.max(0, percent))
  const n = Math.floor(p / 10)
  return `\x1b[38;5;208m${'▓'.repeat(n)}\x1b[0;2m${'░'.repeat(10 - n)}\x1b[0m ${Math.floor(p)}%`
}

// one line per event in AI_env's live /logs folder; a missing or read-only /logs drops the line quietly
const LOG = '/logs/tokenbar.log'
let logged = Promise.resolve()
function log($: EngineInterface, level: 'INFO' | 'ERROR', event: string, detail = '') {
  const line = [new Date().toISOString().replace(/\.\d+Z$/, 'Z'), level, event, detail.replace(/[\r\n]/g, ' ')].filter(Boolean).join(' ')
  logged = logged.then(() => $.process.run(['sh', '-c', 'printf "%s\\n" "$1" >> "$2"', 'sh', line, LOG], { timeoutMs: 2000 })).then(() => {}, () => {})
}
// the numbers last logged: a repaint logs only when they change, never a process per repaint
// shortcut: a reload empties this, so the same numbers log once more; keep it in an atom if that matters
let lastBar: string | undefined

/** Draws the bar in the status line: the context window's fill, its tokens, and the 5-hour window's use with a countdown to its reset. */
export const register: Register = on => {
  // a repaint reuses the last answer: tick once a minute so the reset countdown moves while idle
  on('session.start', ($, e, next) => {
    log($, 'INFO', 'session.start')
    $.clock.every(60_000, () => void update($, measured, n => n + 1).catch(() => log($, 'ERROR', 'tick', 'failed')))
    return next(e)
  })

  // each write redraws the status line, which reads the atom
  on('session.measure', async ($, e, next) => {
    await update($, measured, n => n + 1)
    return next(e)
  }).catch(($, e, next) => { log($, 'ERROR', 'session.measure', next.error.kind); return next(e) }) // a failed state write never blocks the measurement

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    await read($, measured)
    const { context: c, rateLimits } = await $.session.usage().catch(err => { log($, 'ERROR', 'session.usage', 'failed'); throw err })
    const five = rateLimits.find(r => r.kind === 'five_hour')
    const resetsIn = five?.resetsAt ? (Date.parse(five.resetsAt) - (await $.clock.now())) / 1000 : undefined
    const numbers = [
      c.percent !== undefined ? `context ${Math.floor(Math.min(100, Math.max(0, c.percent)))}%` : '',
      c.tokens !== undefined ? `tokens ${c.tokens}` : '',
      five ? `5h ${Math.round(five.percentUsed)}%` : '',
      Number.isFinite(resetsIn) ? `reset ${Math.floor(Math.max(0, resetsIn as number) / 60)}m` : '',
    ].filter(Boolean).join(' ')
    if (numbers !== lastBar) log($, 'INFO', 'bar', (lastBar = numbers))
    const bar = [
      c.percent !== undefined ? context(c.percent) : '',
      c.tokens !== undefined ? `${tokens(c.tokens)} tok` : '',
      five ? `5h ${Math.round(five.percentUsed)}%${Number.isFinite(resetsIn) ? ` ↻ ${duration(resetsIn as number)}` : ''}` : '',
      e.props.text ?? '',
    ].filter(Boolean).join(' · ')
    // the engine draws the text as it draws a statusLine command's output: dim, cut to the rows and columns
    return next({ ...e, props: { ...e.props, text: bar || e.props.text } })
  })
}
