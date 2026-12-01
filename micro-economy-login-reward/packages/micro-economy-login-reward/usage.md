# micro-economy-login-reward

Login rewards a player claims day by day. A `LoginRewardCollection` row is one login bonus (a GS2 bonus model);
its `LoginReward` rows are its steps, each with the rewards one claim grants.

## In the DSL

- The package ships no bonus. Author a `LoginRewardCollection` row and its `LoginReward` rows, with
  `instance(loginReward.type("LoginRewardCollection"), "<id>", values)` and
  `instance(loginReward.type("LoginReward"), "<id>", { loginRewardCollection: "<collection id>", acquireActions: [] })`,
  or with an overlay of `LoginReward` when you add properties to it (a display name, the coins a step pays) and
  append the rewards to `acquireActions`.
- `mode: "streaming"` moves on one step per day claimed and needs `resetHour` (a UTC hour) and `repeat`.
  `mode: "schedule"` picks the step by the days since a `foundation-economy-schedule` `Schedule` row started and needs
  `schedule`.
- The steps follow the `LoginReward` row ids in character order, not the order you author them: `day10` comes before
  `day2`. Give the ids the same number of digits (`day01`, `day02`, ...) when there are ten steps or more.

## In the game

- Use the package's `LoginRewardCollectionReceiveButton` (surface key `ReceiveButton` on `LoginRewardCollection`) to
  claim today's step; do not write the call. Put it below a `LoginRewardCollectionHandler` whose Inspector field `_id`
  is the collection's row id.
- GS2 refuses a second claim on the same day. The refusal reaches the button's `OnFailed`; nothing is granted twice,
  so the button needs no check of its own before the press.
- To show whether today's step is claimed in `streaming` mode, compare `LastReceivedAt` (UTC; null before the first
  claim) with the latest day boundary, on the session's GS2 clock:

  ```csharp
  var nowMs = Gs2Bind.Clock.Gs2SessionClock.NowUnixMs(session);
  const long dayMs = 86_400_000;
  var resetMs = (long)collection.ResetHour.Value * 3_600_000;
  var boundaryMs = nowMs - ((nowMs - resetMs) % dayMs + dayMs) % dayMs;
  var claimedToday = collection.LastReceivedAt is { } last
      && new DateTimeOffset(last).ToUnixTimeMilliseconds() >= boundaryMs;
  ```

  `session` is `Gs2.Unity.Util.Gs2GameSessionHolder.Instance.GameSession` and `collection` the handler's `Model`.
  Run it again when the handler's row updates and when the clock passes `boundaryMs + dayMs`: crossing the boundary
  changes no row. This holds only for `streaming`; the boundary of `schedule` mode is not covered here.
- `LoginRewardCollection` also has a generated `MissedReceive` method for `missedReceiveRelief`; it has no button.
