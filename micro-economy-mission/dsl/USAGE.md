# micro-economy-mission

Missions a player completes by raising counters. A `MissionCollection` row is one mission group (a GS2 mission group
model) that resets daily, weekly, monthly or never; its `Mission` rows are its tasks, each complete when a
`MissionCounter` reaches the task's `targetValue`. `MissionSetting` holds the reset day and hour every group and
counter shares. Everything runs in the GS2-Mission namespace `Mission`.

## In the DSL

- The package ships no row. Author:
  - the `MissionSetting` row, `instance(mission.type("MissionSetting"), "missionsetting", { resetHour, resetDayOfWeek,
    resetDayOfMonth })` (it is single entry: its id is always `missionsetting`); `resetHour` is a UTC hour, and
    `resetDayOfWeek` and `resetDayOfMonth` are UTC days too: with `resetHour` 15 (midnight in Japan), `sunday` resets
    the week at Monday 0:00 in Japan;
  - one `MissionCounter` row per thing the game counts, such as `battles` or `gachaDraws`;
  - one `MissionCollection` row per group, with `scope` (`daily`, `weekly`, `monthly` or `notReset`) and, for a
    limited-time group, `schedule`, the id of a `foundation-economy-schedule` `Schedule` row. `schedule` is the period
    in which the group's missions can be completed: a counter that rises outside it completes nothing, and a mission completed inside it can be received after it ends. A mission for one weekday only is a group
    with a weekly `Schedule` of that day;
  - one `Mission` row per task, with `missionCollection`, `counter`, `targetValue` and the rewards in
    `completeAcquireActions` (append them in an overlay of `Mission` with `actionPropertyTransforms`).
- A task compares its `targetValue` with its counter's value in its group's `scope`: in a `daily` group, the count of
  today (`todayValue`); in `weekly` and `monthly` groups, that of this week or month; in a `notReset` group, the
  all-time total (`totalValue`). The counter keeps all four values, so one counter can serve groups of every scope.
- A counter rises only through the transform `IncreaseMissionCounter` (`counter` the row id, `value` the amount). Its
  category is `acquire`, so it goes in an acquire action list of the action being counted, in the same GS2
  transaction:
  - a quest clear: the quest's `completeAcquireActions`;
  - a gacha draw: `micro-shop-character-gacha`'s `drawAcquireActions`, which run once per draw;
  - an exchange: the rate model's `acquireActions`.

  An action whose type has only consume or verify lists, such as a stamina cost, cannot raise a counter: count it
  through an acquire list of the same action instead. An overlay attaches one transform per action property, so to
  add a counter to a list that already has an action of yours, bundle both in one transform of your own ("Bundling
  several actions" in the REFERENCE.md of `gs2-studio-dsl`).

## In the game

- Claim a task's rewards with the generated method `Receive` of the `Mission` row. It takes no argument, so a
  button can call it: the package has none, so add a `UiItem.buttonAction` on `Mission` in your own package, as the
  live demo's `ReceiveButton` does. GS2 refuses to claim a task that is not complete, or one already claimed.
- `MissionCollection` also has a generated `Receive(missionTaskNames, config)`, which claims the tasks of the group
  whose row ids you pass in `missionTaskNames`. A button cannot fill that list: call it from code, with the ids of
  the completed tasks not yet claimed.
- A `Mission` row's `completed` and `received` say whether the player completed and claimed the task;
  `MissionCompletedActiveToggle` and `MissionReceivedActiveToggle` follow them. A `MissionCounter` row's
  `todayValue`, `weeklyValue`, `monthlyValue` and `totalValue` are the counter's values, shown by the package's
  labels (`MissionCounterTotalValueLabel` and the others).
- When a group next resets is its `nextResetAt`. Place a `MissionCollectionHandler` whose `_id` is the group's row
  id and put `MissionCollectionNextResetCountdown` below it to show the time left. GS2 returns it for a player who has
  completed nothing yet too. A group whose `scope` is `notReset` never resets, and GS2 gives it a time in 2099: do not
  show a countdown for it.
  A `MissionCollectionListHandler` whose `_axis` is `MissionMissionMaster` does not read it, and one whose `_axis` is
  `MissionMissionUser` lists only the groups GS2 has a record of for the player: use the handler of the one row.
- GS2 works `nextResetAt` out when it returns the row, so it is the value of the time the row was read: passing it
  changes no row. The package's `NextResetCountdown` reads the group again when it reaches zero (`invalidateAtZero`),
  once for each `nextResetAt`, also when it is shown again after the time has passed, and a little later again while
  GS2 still answers with the time just passed. Place it below the `MissionCollectionHandler`, not a list's row, and
  write no script that calls `Invalidate()` (remove one written for an earlier version). To catch the reset when it
  happens, put the countdown on a GameObject that stays active. Do not call `Invalidate()` or `Reload()` after a
  claim: the handlers follow the result of `Receive`.
