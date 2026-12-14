# Changelog

## [0.1.0] - 2026-12-14

### 🚀 Features

- A bar in the status line: the context window's fill as ten orange cells
  with its percentage, the tokens in the context, and the 5-hour window's use
  with a countdown to its reset (#2)
- Your own `statusLine` command is kept: its output follows the bar after
  ` · `, with its colors and extra lines (#2)
- Redraws after each turn and once a minute, so the reset countdown moves
  while the session is idle (#2)
