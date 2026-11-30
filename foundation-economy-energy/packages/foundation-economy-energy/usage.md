# foundation-economy-energy

Stamina that recovers over time. Each `Energy` row is one stamina; its id is the GS2 Stamina model name.

## In the DSL

- The package ships no `Energy` row. Author the one the game uses with
  `instance(energy.type("Energy"), "<id>", values)`. Unless `useOverflow` is `true`, give `overflowedMaximum` the
  same value as `defaultMaximum`.
- Spend stamina with the transform `ConsumeEnergy`, for example appended to an action's `consumeActions` in an
  overlay, and give it with `RecoveryEnergy`. Their `energy` parameter is the row id.
- Time-based recovery stops at `currentMaximumValue`. `RecoveryEnergy` goes above it, up to `overflowedMaximum`, only
  when `useOverflow` is `true`.

## In the game

- Place an `EnergyHandler` whose Inspector field `_id` is the row id. Put the package's items below it:
  - `EnergyStaminaLabel` shows `{currentValue}/{currentMaximumValue}`, such as `15/20`, with no other words. For
    other text, such as `Stamina 15 / 20`, add a `templateLabel` of your own on the type, with a new class name.
  - `EnergyNextRecoveryCountdown` shows the time left to the next recovery (`m:ss`). While the stamina is full there
    is no next recovery: it shows empty text and its `OnCounting` sends `false`. To show something such as "Full"
    instead, use `EnergyFullActiveToggle`, which is true while `currentValue` is at least `currentMaximumValue`.
  - `EnergyStaminaGauge` fills by `currentValue` out of `currentMaximumValue`.
- Do not call `Invalidate` or `Reload`, and do not write a timer, to make a recovery show. The handler predicts each
  recovery on the session's GS2 clock and updates the row, and every item below it, when it happens; a value an
  action returns replaces the prediction. This is the handler the Unity project's `Assets/GS2Studio/AGENTS.md` means
  by one that predicts a change itself: its time-boundary `Invalidate` rule does not apply to stamina recovery.
- Allow a button that spends stamina only while the player has enough, with an `interactable` that reads this row:
  `UiCond.gte(UiSource.rowProp(energy.type("Energy"), "<id>", "currentValue"), UiSource.prop("<cost>"))`. GS2 refuses
  to consume more than the current value, and the whole transaction fails.
