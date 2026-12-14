import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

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

export const register: Register = on => {
  // a repaint reuses the last answer: tick once a minute so the reset countdown moves while idle
  on('session.start', ($, e, next) => {
    $.clock.every(60_000, () => void update($, measured, n => n + 1).catch(() => {}))
    return next(e)
  })

  // each write redraws the status line, which reads the atom
  on('session.measure', async ($, e, next) => {
    await update($, measured, n => n + 1)
    return next(e)
  }).catch(($, e, next) => next(e)) // a failed state write never blocks the measurement

  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    await read($, measured)
    const { context: c, rateLimits } = await $.session.usage()
    const five = rateLimits.find(r => r.kind === 'five_hour')
    const resetsIn = five?.resetsAt ? (Date.parse(five.resetsAt) - (await $.clock.now())) / 1000 : undefined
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
