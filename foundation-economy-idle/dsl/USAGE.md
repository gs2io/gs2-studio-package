# foundation-economy-idle

Rewards that build up while the player is away, kept by GS2-Idle in the namespace `Idle` (category `Idle`). The one
`IdleStatus` row holds the settings and the player's idle time; each `IdleReward` row is the reward of one interval.

## In the DSL

- The package ships no row. Author the one `IdleStatus` row with `rewardIntervalMinutes` and
  `defaultMaximumIdleMinutes`, and one or more `IdleReward` rows. A receive gives the first full interval the first
  `IdleReward` row's `acquireActions`, the second interval the second row's, and so on, starting over after the last
  row. Every receive begins at the first row again: a player who receives after each interval only ever gets that one.
- `rewardResetMode` says what a receive does with the minutes short of a full interval: `Reset`, the default, drops
  them, and `CarryOver` counts them toward the next reward.
- `idlePeriodSchedule` and `receivePeriodSchedule` each refer to a `Schedule` row of `foundation-economy-schedule`.
  Leave one empty for no limit.
  - `idlePeriodSchedule` is when idle time builds up. It stops at the end of the period, and what has built up can still
    be received afterwards unless `receivePeriodSchedule` says otherwise.
  - `receivePeriodSchedule` is when the player can receive. Outside it GS2 refuses `Receive`
    (`schedule.notInSchedule`); idle time builds up all the same.
- Setting or changing `idlePeriodSchedule` in a game already played starts every player's idle time over: what they had
  not received is lost.

## When idle time starts over

With an `idlePeriodSchedule`, GS2 counts only from the start of the current period. Idle time from before it is lost, so
have players receive before one of these happens:

- The start of the period moves later, such as when the `startAt` of the same `Schedule` row is changed for the next
  event. Naming another row starts over too (see above).
- A repeating schedule (`daily`, `weekly`, `monthly`, `custom`) opens again.
- The trigger of a `relative` schedule is fired again with `PullTrigger`. `TriggerSchedule`, while the period is open,
  moves only its end and keeps the idle time.
- The trigger of a `relative` schedule is removed: with `ClearTrigger`, or by GS2 30 days after it expires.

When `idlePeriodSchedule` is the schedule of a `micro-shop-subscription` subscription's `renewalTrigger`, set
`triggerStartMode: "keep"` on the `StoreSubscription` row (`micro-shop-subscription` 0.0.6 or later) if unreceived
rewards must be kept:

- With `keep`, a renewal or assigning the receipt again extends the period and keeps the idle time while the subscription
  continues.
- With `renew`, or while the row leaves it empty, GS2 fires that trigger again at every notice the store sends about the
  subscription (a renewal, but also turning automatic renewal off or a change of plan) and whenever the game assigns the
  receipt, such as when purchases are restored. Each of these loses the rewards not received by then, and the player
  cannot see most of them coming.
- In both modes GS2 removes the trigger once the player holds no active subscription, such as when it ends or its period
  runs out over a failed payment, and the rewards not received by then are lost.

## In the game

- Receive with the generated method `Receive` of the `IdleStatus` binder, or a button of your own that calls it.
- `currentIdleMinutes` is the idle time so far, up to `maximumIdleMinutes`. `nextRewardsAt` is when the next reward is
  added. GS2 answers the UNIX epoch when waiting adds none: outside the idle period, or when the next interval would end
  after the limit or the end of the period.
