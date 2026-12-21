# foundation-economy-energy

Stamina that recovers over time. Each `Energy` row is one stamina; its id is the GS2 Stamina model name.

## In the DSL

- The package ships no `Energy` row. Author the one the game uses with
  `instance(energy.type("Energy"), "<id>", values)`. Unless `useOverflow` is `true`, give `overflowedMaximum` the
  same value as `defaultMaximum`.
- Spend stamina with the transform `ConsumeEnergy`, for example appended to an action's `consumeActions` in an
  overlay, and give it with `RecoveryEnergy`. Their `energy` parameter is the row id.
- `ConsumeEnergy`'s `value` must be 1 or more: GS2 refuses to consume 0, and the whole transaction fails, such as
  the start of a quest whose stamina cost is 0. When the cost comes from a property of the row that may be 0,
  call `ConsumeEnergy` through a transform of your own whose delegation output has a condition, so a row with 0 gets
  no stamina action:

  ```ts
  const ConsumeStaminaCost = defineActionTransform("ConsumeStaminaCost", {
    category: "consume",
    parameters: { cost: { type: PT.int32() } },
    outputs: [
      {
        kind: "delegation",
        target: { transformPackageId: energy.packageId, transformId: energy.transformId("ConsumeEnergy") },
        conditions: [{ sourceParameter: "cost", operator: "gt", value: 0 }],
        arguments: {
          energy: { kind: "static", value: "<id>" },
          value: { kind: "parameter", sourceParameter: "cost" },
        },
      },
    ],
  });
  ```

  Attach it to the action property in place of `ConsumeEnergy`, passing the row's cost to `cost`. See "Bundling
  several actions" in the REFERENCE.md of `gs2-studio-dsl`.
- Time-based recovery stops at `currentMaximumValue`. `RecoveryEnergy` goes above it, up to `overflowedMaximum`, only
  when `useOverflow` is `true`. `currentValue` is everything the player holds, including what is above
  `currentMaximumValue`: GS2's `overflowValue` is the part of it above the maximum, not an amount on top of it.
- A refill above what the stamina can hold is cut off: `RecoveryEnergy` stops at `overflowedMaximum` when
  `useOverflow` is `true`, and at the player's `currentMaximumValue` otherwise.
- `VerifyEnergyValueAtMost` (`energy`, `value`) passes while `currentValue` is at most `value`. Put it in the verify
  actions of an exchange that refills stamina, with what the stamina can hold minus the refill, so that GS2 refuses
  the exchange rather than cut the refill off. It checks the same value whatever the count of the exchange, so keep
  such an exchange to a count of 1.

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
