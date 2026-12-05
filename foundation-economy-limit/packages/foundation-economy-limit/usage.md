# foundation-economy-limit

Allowances such as "three times a day", kept by GS2-Limit in the namespace `Limit`. A `UsageLimit` row is one reset
schedule (a GS2 limit model); a `UsageLimitCounter` row is one counter that follows it, counted per player. The maximum
is not stored in the package: each action that counts passes it. No other feature package depends on it; the game's
own actions call its transforms.

## In the DSL

- The package ships no row. Author one `UsageLimit` row per reset schedule, with `resetType`:
  - `daily` resets every day at `resetHour`, `weekly` on `resetDayOfWeek` at `resetHour`, `monthly` on
    `resetDayOfMonth` at `resetHour`. `resetHour` is a UTC hour.
  - `days` resets every `days` days counted from `anchorTimestamp`; `notReset` never resets.
- Author one `UsageLimitCounter` row per thing counted, with `limit`, the id of its `UsageLimit` row:
  `instance(limit.type("UsageLimitCounter"), "free_gacha", { limit: "daily" })`. Several counters can share one
  schedule.
- Count with the transforms, from the game's own actions such as an exchange's consume actions:
  - `CountUpUsageLimit` (`limit`, `counter`, `countUpValue`, `maxValue`) adds `countUpValue`, and GS2 refuses it when
    the count would exceed `maxValue`, so the whole exchange fails.
  - `VerifyUsageLimitNotReached` (`limit`, `counter`, `maxValue`) passes while the count is below `maxValue`.
  - `CountDownUsageLimit` (`limit`, `counter`, `countDownValue`) gives uses back; `ResetUsageLimitCounter`
    (`limit`, `counter`) clears the counter.
- To show the maximum in the game, keep it on a property of your own overlay of `UsageLimitCounter` and pass that
  property as `maxValue`, as the live demo does with `freeMax` and `adMax` (`UsageLimitCounter` is the overlay):

  ```ts
  ActionProgram.transform(limit.packageId, limit.transformId("CountUpUsageLimit"), [
    Arg.domainProperty(
      "limit",
      Source.parent(Source.direct(limit.type("UsageLimitCounter"), limit.propertyId("UsageLimitCounter", "limit")))
    ),
    Arg.domainProperty("counter", Source.direct(UsageLimitCounter, "id")),
    Arg.static("countUpValue", 1),
    Arg.domainProperty("maxValue", Source.direct(UsageLimitCounter, "freeMax")),
  ])
  ```

## In the game

- `count` is the player's uses since the last reset, and `nextResetAt` when the counter next starts over. GS2 starts
  it over without an action, so a handler keeps the old `count` until it reads again: once `nextResetAt` has passed,
  call the handler's `Invalidate()`.
- A `UsageLimitCounterHandler` needs `_id` (the counter's row id) and `_limit` (its `UsageLimit` row id), and a
  script's call to `SetSdkKeys(...)` with the counter's row id, the `counterName` of the GS2 counter. It loads nothing
  until all three are set.
- The package has no button. Give the game's exchange a delegated action (`Gs2Exchange:RateModel.Exchange` with
  `count` 1) on the counter type and put its button below the counter's handler, as the live demo's `UseFree` does.
