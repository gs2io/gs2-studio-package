# micro-economy-login-reward

Login rewards a player claims day by day. A `LoginRewardCollection` row is one login bonus (a GS2 bonus model);
its `LoginReward` rows are its steps, each with the rewards one claim grants.

## In the DSL

- The package ships no bonus. Author a `LoginRewardCollection` row and its `LoginReward` rows, with
  `instance(loginReward.type("LoginRewardCollection"), "<id>", values)` and
  `instance(loginReward.type("LoginReward"), "<id>", { loginRewardCollection: "<collection id>", acquireActions: [] })`,
  or with an overlay of `LoginReward` when you add properties to it (a display name, the coins a step pays) and
  append the rewards to `acquireActions`. Every step needs at least one reward: a step whose `acquireActions` stays
  empty blocks deploy, so `acquireActions: []` above is only a start until the overlay's rewards fill it.
- `mode: "streaming"` moves on one step per day claimed and needs `resetHour` (a UTC hour) and `repeat`.
  `mode: "schedule"` picks the step by the days since a `foundation-economy-schedule` `Schedule` row started and needs
  `schedule`.
- The steps follow the `LoginReward` row ids in character order, not the order you author them: `day10` comes before
  `day2`. Give the ids the same number of digits (`day01`, `day02`, ...) when there are ten steps or more.

## In the game

- Use the package's `LoginRewardCollectionReceiveButton` (surface key `ReceiveButton` on `LoginRewardCollection`) to
  claim today's step; do not write the call. Put it below a `LoginRewardCollectionHandler` whose Inspector field `_id`
  is the collection's row id.
- Whether today's step can be claimed is the row's `receivable`, and when the next one can be is its
  `nextReceivableAt` (no value when no further step can be claimed). Put the package's items below the same handler:
  - `LoginRewardCollectionReceivableInteractable` on the Receive button allows it only while `receivable` is true.
  - `LoginRewardCollectionReceivableActiveToggle` is true while `receivable` is true, for example to show a badge.
  - `LoginRewardCollectionNextReceivableCountdown` shows the time left to `nextReceivableAt`, and empty text while it
    has no value.
- Which steps were claimed is the collection's `receivedSteps`, one `bool` per step in step order, as long as the
  steps reached so far: it starts empty, grows with each claim and is empty again when the bonus starts over. Read
  the number of days from the `LoginReward` rows (a `LoginRewardListHandler`'s `Count`), not from its length. To mark each day in
  a list of the `LoginReward` rows, give the day row an `activeToggle` of
  `UiCond.rowElement(<the collection's handle>, "receivedSteps")`, as the live demo's `ReceivedActiveToggle` does
  (REFERENCE's `UiCond` table says how it reads). No UI item counts the claimed days; to show "day 3 of 7", count the
  true entries of the collection binder's `ReceivedSteps` in a script.
- `lastReceivedAt` is unset until the first claim, so `UiCond.truthy` of it tells whether the player has ever claimed.
- GS2 works both values out when it returns the row and does not store them, so they are the values of the time the
  row was read: passing `nextReceivableAt` changes no row. The package's `NextReceivableCountdown` reads the row again
  when it reaches zero (`invalidateAtZero`), once for each `nextReceivableAt`, also when it is shown again after the
  time has passed, and a little later again while GS2 still answers with the time just passed. Place it below the
  `LoginRewardCollectionHandler`, not a list's row, and write no script that calls `Invalidate()` (remove one written
  for an earlier version). To catch the change when it happens, put the countdown on a GameObject that stays active.
  Do not call `Invalidate()` or `Reload()` after a claim: the handler follows the result of the Receive action.
- In `streaming` mode `nextReceivableAt` is the next daily reset (`resetHour`). In `schedule` mode it is the start of
  the next step, counted in days from the start of the `Schedule` row's event.
- A bonus with a `schedule`, in either mode, can be read and claimed only while that `Schedule` row's event is open.
  Before the event opens and after it closes, GS2 refuses to read the player's row of the bonus with BadRequest
  `schedule.notInSchedule`, and refuses a claim the same way. The `LoginRewardCollectionHandler` then loads nothing:
  it raises `Failed` and logs the error, and `receivable`, `nextReceivableAt` and `receivedSteps` are not read.
- Show such a bonus's UI only while its event is open. A `ScheduleListHandler` of `foundation-economy-schedule` lists
  the events open now, and that package's USAGE shows how to read an event's period from the game's code.
- A row of a `LoginRewardCollectionListHandler` whose `_axis` is `LoginRewardLoginRewardMaster` does not read the
  player's row of its bonus, so one bonus out of its period does not make the list fail. To show a bonus's
  `receivable`, `nextReceivableAt` or `receivedSteps`, use a `LoginRewardCollectionHandler` whose `_id` is that
  bonus's row id.
- GS2 refuses a second claim on the same day. The refusal reaches the button's `OnFailed`; nothing is granted twice.
- `LoginRewardCollection` also has a generated `MissedReceive` method for `missedReceiveRelief`; it has no button.
