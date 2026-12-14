import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On, SessionUsage } from 'claude-code'

const NOW = Date.parse('2026-01-01T00:00:00Z')
const at = (s: number) => new Date(NOW + s * 1000).toISOString()
const ORANGE = '\x1b[38;5;208m', DIM = '\x1b[0;2m', OFF = '\x1b[0m'
const BAR42 = `${ORANGE}▓▓▓▓${DIM}░░░░░░${OFF} 42%`
const PROPS = { text: null as string | null, isManaged: false, isWorking: false, maxRows: 1, columns: 100 }

// the status line text that reaches the engine, which draws it as a statusLine command's output
async function line($: Engine, on: On, usage: Partial<SessionUsage>, props: Partial<typeof PROPS> = {}) {
  mock.clock(on, { now: NOW })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000 }, rateLimits: [], ...usage } }))
  let seen: typeof PROPS | undefined
  on('ui.render', ($, e, next) => { seen = e.props as typeof PROPS; return next(e) })
  const ui = await $.ui.mount({ plugin: 'tokenbar', surface: 'terminal', component: 'StatusLine', props: { ...PROPS, ...props } })
  await ui.unmount()
  return seen
}

const FULL = { context: { window: 200000, tokens: 84321, percent: 42 }, rateLimits: [{ kind: 'five_hour', percentUsed: 23.4, resetsAt: at(8040) }] }

test('full row, then the user\'s own status line text', async ($, on) => {
  expect((await line($, on, FULL, { text: 'mine v1' }))?.text).toBe(`${BAR42} · 84k tok · 5h 23% ↻ 2h14m · mine v1`)
})

test('without the user\'s text: the bar alone, no trailing separator', async ($, on) => {
  expect((await line($, on, FULL))?.text).toBe(`${BAR42} · 84k tok · 5h 23% ↻ 2h14m`)
})

test('empty user text is left out', async ($, on) => {
  expect((await line($, on, FULL, { text: '' }))?.text).toBe(`${BAR42} · 84k tok · 5h 23% ↻ 2h14m`)
})

test('missing context percent leaves out the bar', async ($, on) => {
  expect((await line($, on, { ...FULL, context: { window: 1, tokens: 84321 } }))?.text).toBe('84k tok · 5h 23% ↻ 2h14m')
})

test('missing tokens are left out', async ($, on) => {
  expect((await line($, on, { ...FULL, context: { window: 1, percent: 42 } }))?.text).toBe(`${BAR42} · 5h 23% ↻ 2h14m`)
})

test('no five-hour window (off a subscription, or only seven_day) is left out', async ($, on) => {
  expect((await line($, on, { ...FULL, rateLimits: [{ kind: 'seven_day', percentUsed: 50 }] }))?.text).toBe(`${BAR42} · 84k tok`)
})

test('no reset time drops only the countdown; percent rounded', async ($, on) => {
  expect((await line($, on, { ...FULL, rateLimits: [{ kind: 'five_hour', percentUsed: 23.5 }] }))?.text).toBe(`${BAR42} · 84k tok · 5h 24%`)
})

test('nothing known and no user text: the engine gets the text unchanged', async ($, on) => {
  expect((await line($, on, { context: { window: 1 } }))?.text).toBe(null)
})

test('nothing known: the user\'s text alone', async ($, on) => {
  expect((await line($, on, { context: { window: 1 } }, { text: 'mine' }))?.text).toBe('mine')
})

for (const [percent, cells, shown] of [[-5, 0, 0], [0, 0, 0], [9.9, 0, 9], [100, 10, 100], [130, 10, 100]] as const) {
  test(`context ${percent}% is clamped: ${cells} cells, ${shown}%`, async ($, on) => {
    expect((await line($, on, { context: { window: 1, percent } }))?.text)
      .toBe(`${ORANGE}${'▓'.repeat(cells)}${DIM}${'░'.repeat(10 - cells)}${OFF} ${shown}%`)
  })
}

for (const [n, shown] of [[1534000, '1.5M'], [2000000, '2M'], [84321, '84k'], [1000, '1k'], [999, '999'], [0, '0']] as const) {
  test(`${n} tokens read ${shown}`, async ($, on) => {
    expect((await line($, on, { context: { window: 1, tokens: n } }))?.text).toBe(`${shown} tok`)
  })
}

for (const [s, shown] of [[8040, '2h14m'], [3660, '1h01m'], [300, '5m'], [59, '0m'], [-120, '0m']] as const) {
  test(`reset in ${s}s reads ${shown}`, async ($, on) => {
    expect((await line($, on, { context: { window: 1 }, rateLimits: [{ kind: 'five_hour', percentUsed: 7, resetsAt: at(s) }] }))?.text).toBe(`5h 7% ↻ ${shown}`)
  })
}

test('an unreadable reset time drops only the countdown', async ($, on) => {
  expect((await line($, on, { context: { window: 1 }, rateLimits: [{ kind: 'five_hour', percentUsed: 7, resetsAt: 'soon' }] }))?.text).toBe('5h 7%')
})

test('narrow columns: rows and columns reach the engine unchanged, which cuts the line', async ($, on) => {
  const seen = await line($, on, FULL, { text: 'mine', columns: 20, maxRows: 0 })
  expect([seen?.columns, seen?.maxRows, seen?.text]).toEqual([20, 0, `${BAR42} · 84k tok · 5h 23% ↻ 2h14m · mine`])
})

test('redraws with the new figures when the engine measures', async ($, on) => {
  mock.clock(on, { now: NOW })
  let usage: SessionUsage = { startedAt: 0, context: { window: 1, tokens: 999 }, rateLimits: [] }
  on('session.usage', () => ({ value: usage }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('ui.render', ($, e) => { const { Text } = $.ui.resolve(e); return <Text>{(e.props as typeof PROPS).text ?? ''}</Text> })
  const ui = await $.ui.mount({ plugin: 'tokenbar', surface: 'terminal', component: 'StatusLine', props: PROPS })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('999 tok')
  usage = { ...usage, context: { window: 1, tokens: 84321 } }
  await $.session.measure({ context: usage.context, rateLimits: [], changed: ['context'] })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('84k tok')
  await ui.unmount()
})

test('a multi-line status line: the bar before its first line, the others kept', async ($, on) => {
  expect((await line($, on, FULL, { text: 'one\ntwo' }))?.text).toBe(`${BAR42} · 84k tok · 5h 23% ↻ 2h14m · one\ntwo`)
})

test('the reset countdown moves once a minute while idle', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 1 }, rateLimits: [{ kind: 'five_hour', percentUsed: 7, resetsAt: at(8040) }] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => { const { Text } = $.ui.resolve(e); return <Text>{(e.props as typeof PROPS).text ?? ''}</Text> })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'tokenbar', surface: 'terminal', component: 'StatusLine', props: { ...PROPS, text: 'mine' } })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('5h 7% ↻ 2h14m · mine')
  await clock.advance(60_000)
  expect((await ui.find({ type: 'Text' }))?.text).toBe('5h 7% ↻ 2h13m · mine')
  await clock.advance(59_000)
  expect((await ui.find({ type: 'Text' }))?.text).toBe('5h 7% ↻ 2h13m · mine')
  await clock.advance(1_000)
  expect((await ui.find({ type: 'Text' }))?.text).toBe('5h 7% ↻ 2h12m · mine')
  await ui.unmount()
})

// boundaries checked against statusline.sh
for (const [n, shown] of [[999999, '999k'], [1000000, '1M'], [1050000, '1M'], [12345678, '12.3M']] as const) {
  test(`${n} tokens read ${shown}`, async ($, on) => {
    expect((await line($, on, { context: { window: 1, tokens: n } }))?.text).toBe(`${shown} tok`)
  })
}

for (const [s, shown] of [[0, '0m'], [3600, '1h00m'], [86400, '24h00m'], [90000, '25h00m']] as const) {
  test(`reset in ${s}s reads ${shown}`, async ($, on) => {
    expect((await line($, on, { context: { window: 1 }, rateLimits: [{ kind: 'five_hour', percentUsed: 7, resetsAt: at(s) }] }))?.text).toBe(`5h 7% ↻ ${shown}`)
  })
}

for (const [percent, cells, shown] of [[9.99, 0, 9], [10, 1, 10], [99.9, 9, 99]] as const) {
  test(`context ${percent}%: ${cells} cells, ${shown}%`, async ($, on) => {
    expect((await line($, on, { context: { window: 1, percent } }))?.text)
      .toBe(`${ORANGE}${'▓'.repeat(cells)}${DIM}${'░'.repeat(10 - cells)}${OFF} ${shown}%`)
  })
}

for (const [percent, shown] of [[150, '150%'], [99.5, '100%']] as const) {
  test(`5h ${percent}% reads ${shown}`, async ($, on) => {
    expect((await line($, on, { context: { window: 1 }, rateLimits: [{ kind: 'five_hour', percentUsed: percent }] }))?.text).toBe(`5h ${shown}`)
  })
}

test('managed status line: the bar alone, isManaged passed on', async ($, on) => {
  const seen = await line($, on, FULL, { isManaged: true })
  expect([seen?.text, seen?.isManaged]).toEqual([`${BAR42} · 84k tok · 5h 23% ↻ 2h14m`, true])
})
