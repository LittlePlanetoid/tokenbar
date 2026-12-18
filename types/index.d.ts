/** Counts the engine's measurements, so the status line redraws on each. */
export type Measured = number

declare module 'claude-code' {
  interface PluginState {
    'tokenbar': { measured: Measured }
  }
}
