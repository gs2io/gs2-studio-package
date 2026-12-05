# micro-liveops-ranking

Global rankings of every player's score, kept by GS2-Ranking2 in the namespace `Ranking`. A `Ranking` row is one
ranking (a GS2 global ranking model); its `RankingReward` rows are the rewards by rank, each for the places down to
its `thresholdRank`. The package reads the player's own `score`; submitting a score, the list of top players and
claiming a reward are not part of it (see "Not in this package").

## In the DSL

- The package ships no row. Author a `Ranking` row with `orderDirection` (`desc` ranks higher scores first), and
  `sum`, `minimumValue` and `maximumValue` as needed.
- `schedule` is the period in which players can submit scores: the id of a `foundation-economy-schedule` `Schedule`
  row, written as a string. It is not a reference, so `dsl build` does not check that such a row exists: a misspelled
  id reaches GS2 as a schedule event that does not exist.
- Author one `RankingReward` row per rank range, with `ranking`, `thresholdRank` and the rewards in `acquireActions`
  (append them in an overlay of `RankingReward` with `actionPropertyTransforms`). `thresholdRank` is a rank, not a
  score, and players with the same score share a rank.
- The transform `ReceiveRankingReward` (`ranking`, `season`) only records that the player has received the season's
  reward: it is a consume action that GS2 refuses a second time, and it grants nothing and checks no rank. Use it to
  stop a reward of your own from being received twice; it does not hand out the `RankingReward` rows.
- The transform `VerifyRankingScoreReached` (`ranking`, `season`, `score`) passes while the player's score in that
  season is at least `score`, for example as a condition of an exchange.

## In the game

- Place a `RankingHandler` whose `_id` is the ranking's row id, and call its `SetScopeKeys(season)` with a season
  number to read the player's own `score` in that season. Without a season it reads the ranking's settings and no
  score.
- A ranking with no `schedule`, or with a schedule that does not repeat, has one season: `0`. Pass
  `SetScopeKeys(0)`, and `0` to the transforms' `season`. A repeating schedule numbers its seasons from `0` too, one
  more each time it repeats. The SDK also takes no season (`null`), which means the current season; the handler and the
  transforms take a number only.
- A ranking with `RankingReward` rows needs a `schedule` whose period ends: a reward is claimed once its season is
  over. Without a schedule season `0` never ends, so GS2 refuses every claim
  (`ranking2.rankingReward.rankingReward.error.inSchedule`); GS2 Studio also sends `rankingRewards` only with an entry
  period, so deploy leaves the rewards out and says nothing. For a weekly ranking give it a
  `foundation-economy-schedule` `Schedule` row that repeats weekly.
- The current season's number is the schedule's repeat count, which GS2 reads outside the period too:
  `(await gs2.Schedule.Namespace("Schedule").Me(session).Event("<schedule row id>", isInSchedule: false).RepeatSchedule().ModelAsync()).RepeatCount`.
  Without `isInSchedule: false` the read fails between periods, which is when rewards are claimed. Pass the number to
  `SetScopeKeys` rather than working it out from dates in the game's code, which drifts from GS2's count.

## Not in this package

These go through the GS2 SDK from the game's code; the package's live demo
(`micro-liveops-ranking/live-demo/unity/Assets/Showroom/RankingContestState.cs` in
`github:gs2io/gs2-studio-package`) does all three. `gs2` is `Gs2.Unity.Util.Gs2ClientHolder.Instance.Gs2`, and
`gs2.Ranking2.Namespace("Ranking").GlobalRankingModel("<ranking row id>").GlobalRankingSeason(session)` is the
current season (pass a season number as well for another one):

- Submitting a score: `PutGlobalRankingAsync(score)` on the season. GS2-Bind has no generated call for it, so no
  delegated action or button can submit one. GS2 refuses a score outside `schedule`'s period.
- The top players: `GlobalRankingsAsync()` on the season lists the ranking's entries in rank order. No type of the
  package holds other players' entries. The SDK keeps the list it read: call `InvalidateGlobalRankings()` on the
  season before reading it again to get the scores sent since. GS2 works the ranking out again only every few minutes,
  so a score just sent can take that long to appear.
- Claiming the `RankingReward` rewards: `GlobalRankingReceivedReward().ReceiveGlobalRankingRewardAsync()` on the
  season, once the season has ended. GS2 works out the player's rank, runs the rewards of that rank, and refuses a
  second claim. The package has no type for it, so there is no generated method or button.
