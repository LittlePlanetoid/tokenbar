import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { SessionUsage } from 'claude-code'

const NOW = Date.parse('2026-01-01T00:00:00Z')
const PROPS = { text: 'secret status text', isManaged: false, isWorking: false, maxRows: 1, columns: 100 }
const LINE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ (INFO|ERROR) \S+( \S.*)?$/

// a fake session whose process.run hook stands for the shell: it keeps each line tokenbar appends to the log, or fails
// as a missing or read-only /logs does
const setup = (on: Parameters<TestBody>[1], $: Parameters<TestBody>[0], fail?: 'exit' | 'throw') => {
  mock.clock(on, { now: NOW })
  let usage: SessionUsage = { startedAt: 0, context: { window: 1 }, rateLimits: [] }
  const lines: string[] = []
  on('session.usage', () => ({ value: usage }))
  on('process.run', (_, e) => {
    if (fail === 'throw') throw new Error('EROFS')
    if (fail) return { value: { exitCode: 1, stdout: '', stderr: 'sh: /logs/tokenbar.log: No such file or directory', isStdoutTruncated: false, isStderrTruncated: false } }
    expect(e.argv.at(-1)).toBe('/logs/tokenbar.log')
    lines.push(e.argv.at(-2)!)
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  let text: string | null = null
  on('ui.render', ($, e, next) => { text = (e.props as typeof PROPS).text; return next(e) })
  const draw = async (u: Partial<SessionUsage>) => {
    usage = { ...usage, ...u }
    await (await $.ui.mount({ plugin: 'tokenbar', surface: 'terminal', component: 'StatusLine', props: PROPS })).unmount()
    return text
  }
  return { draw, lines }
}

const usage = (percent: number, tokens: number) => ({
  context: { window: 200000, tokens, percent },
  rateLimits: [{ kind: 'five_hour' as const, percentUsed: 23.4, resetsAt: new Date(NOW + 8040_000).toISOString() }],
})

test('a changed bar appends one line with its numbers only; an unchanged repaint appends nothing', async ($, on) => {
  const { draw, lines } = setup(on, $)
  await draw(usage(42, 84321))
  await draw(usage(42, 84321))
  await draw(usage(42, 84321))
  expect(lines.map(l => l.replace(/^\S+ /, ''))).toEqual(['INFO bar context 42% tokens 84321 5h 23% reset 134m'])
  await draw(usage(43, 86000))
  expect(lines.map(l => l.replace(/^\S+ /, ''))).toEqual(['INFO bar context 42% tokens 84321 5h 23% reset 134m', 'INFO bar context 43% tokens 86000 5h 23% reset 134m'])
  for (const l of lines) {
    expect(l).toMatch(LINE)
    expect(l).not.toContain('secret')
  }
})

test('session start appends one line', async ($, on) => {
  const { lines } = setup(on, $)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/secret', surface: 'terminal', isInteractive: true })
  expect(lines.map(l => l.replace(/^\S+ /, ''))).toEqual(['INFO session.start'])
  expect(lines[0]).toMatch(LINE)
})

for (const [fail, what] of [['exit', 'missing'], ['throw', 'read-only']] as const) {
  test(`a ${what} /logs drops the line, throws nothing, and the bar still draws`, async ($, on) => {
    const { draw, lines } = setup(on, $, fail)
    expect(await draw(usage(17, 1000 + fail.length))).toBe(`\x1b[38;5;208m▓${'\x1b[0;2m'}░░░░░░░░░\x1b[0m 17% · 1k tok · 5h 23% ↻ 2h14m · secret status text`)
    expect(lines).toEqual([])
  })
}
