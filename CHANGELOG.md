# Changelog

## [Unreleased]

### 🐛 Bug Fixes

- The log test's mocked `process.run` result now has every field its type
  needs, so `claude plugin validate --strict .` passes again (#15)

### 📚 Documentation

- Technical documentation built with TypeDoc from the code's doc comments
  into `docs/api/`; a CI job builds it on every PR and uploads it as an
  artifact, so a broken doc comment fails the PR (#13)

## [0.2.0] - 2026-12-17

### 🚀 Features

- A run log in `/logs/tokenbar.log`: one line at session start and one each
  time the bar's numbers change, plus errors; numbers only, and nothing is
  written when `/logs` is missing (#9)

## [0.1.1] - 2026-12-14

### 📚 Documentation

- The README installs tokenbar by adding this repository as a marketplace
  from its GitHub URL, then `install tokenbar@tokenbar`, at the prompt and
  from a shell (#5)

## [0.1.0] - 2026-12-14

### 🚀 Features

- A bar in the status line: the context window's fill as ten orange cells
  with its percentage, the tokens in the context, and the 5-hour window's use
  with a countdown to its reset (#2)
- Your own `statusLine` command is kept: its output follows the bar after
  ` · `, with its colors and extra lines (#2)
- Redraws after each turn and once a minute, so the reset countdown moves
  while the session is idle (#2)
