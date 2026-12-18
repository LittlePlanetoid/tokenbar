# tokenbar

A Claude Code plugin that shows, in the status line under the prompt, how full
the context window is and how much of the 5-hour rate-limit window is used:

```
▓▓▓▓░░░░░░ 42% · 84k tok · 5h 23% ↻ 2h14m
```

- `▓▓▓▓░░░░░░ 42%`: the context window's fill, ten cells, the filled ones
  orange, the rest dim.
- `84k tok`: the input tokens the last response was answered over (`999`,
  `84k`, `1.5M`).
- `5h 23% ↻ 2h14m`: the share of the 5-hour window used, and the time until it
  resets.

A value Claude Code does not have yet is left out: before the first response
the row is empty, and off a subscription there is no `5h` part.

tokenbar redraws after each turn, each time the 5-hour window moves a whole
point, and once a minute, so the reset countdown moves while the session is
idle.

## With your own status line

tokenbar keeps the `statusLine` command of your settings. Its output comes
after the bar, joined with ` · `:

```
▓▓▓▓░░░░░░ 42% · 84k tok · 5h 23% ↻ 2h14m · main ✓
```

With no command, or one that prints nothing, the bar stands alone. Claude Code
draws the row as it draws your command's output: dim, your colors kept, each
line cut at the edge of the terminal.

## Log

Where a `/logs` folder exists (AI_env provides one), tokenbar appends to
`/logs/tokenbar.log` one line per session start, per caught error and per change
of the bar's numbers: context %, tokens, 5h % and reset minutes, never prompts,
messages or session ids. Without the folder nothing is written.

## Install

tokenbar is not in the official plugin directory, so you add its GitHub repo as
a marketplace first. At the prompt of a Claude Code terminal session:

```
/plugin marketplace add https://github.com/LittlePlanetoid/tokenbar
/plugin install tokenbar@tokenbar
```

Then pick a scope (user is first).

From a shell:

```
claude plugin marketplace add https://github.com/LittlePlanetoid/tokenbar
claude plugin install tokenbar@tokenbar
```

## Limits

- Terminal only: Claude Code draws the status line there alone.
- Where managed settings name the status line command, Claude Code draws that
  output above tokenbar's row.

## Develop

```
claude --plugin-dir .        # run it from this folder
claude plugin validate .
claude plugin test .
```

Technical documentation: `npx -p typescript@5.7.3 -p typedoc@0.27.9 typedoc` builds it from the
code's doc comments into `docs/api/` (open `docs/api/index.html`); CI builds it on every PR.

## License

MIT
