# micro-economy-mission

Missions a player completes by raising counters, or by meeting conditions checked when the reward is received. A
`MissionCollection` row is one mission group (a GS2 mission group model) that resets daily, weekly, monthly or never.
Its tasks are `Mission` rows, each complete when a `MissionCounter` reaches the task's `targetValue`, and
`VerifiedMission` rows, each received only while its verify actions pass, for a condition on a state such as a level,
an item count or a score. `MissionSetting` holds the reset day and hour every group and counter shares. Everything
runs in the GS2-Mission namespace `Mission`.

## In the DSL

- The package ships no row. Author:
  - the `MissionSetting` row, `instance(mission.type("MissionSetting"), "missionsetting", { resetHour, resetDayOfWeek,
    resetDayOfMonth })` (it is single entry: its id is always `missionsetting`); `resetHour` is a UTC hour, and
    `resetDayOfWeek` and `resetDayOfMonth` are UTC days too: with `resetHour` 15 (midnight in Japan), `sunday` resets
    the week at Monday 0:00 in Japan;
  - one `MissionCounter` row per thing the game counts, such as `battles` or `gachaDraws`. GS2-Mission takes no
    master data without a counter, so a game whose missions are all `VerifiedMission` rows still authors one counter
    row, which nothing needs to raise; the build stops with an error until one exists;
  - one `MissionCollection` row per group, with `scope` (`daily`, `weekly`, `monthly` or `notReset`) and, for a
    limited-time group, `schedule`, the id of a `foundation-economy-schedule` `Schedule` row. `schedule` is the period
    in which the group's `Mission` rows can be completed: a counter that rises outside it completes nothing, and a mission completed inside it can be received after it ends. A mission for one weekday only is a group
    with a weekly `Schedule` of that day;
  - one `Mission` row per task, with `missionCollection`, `counter`, `targetValue` and the rewards in
    `completeAcquireActions` (append them in an overlay of `Mission` with `actionPropertyTransforms`);
  - one `VerifiedMission` row per task completed by a condition, with `missionCollection`, the conditions in
    `verifyActions` and the rewards in `completeAcquireActions` (see "Verified missions").
- A group's `Mission` and `VerifiedMission` rows are all tasks of one GS2 mission group, so their row ids must differ
  within the group: two rows of the same id in one group stop the build with an error. Rows of different groups may
  share an id.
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
- To require a counter's total elsewhere, such as "cleared the tutorial once" before an exchange, put the verify
  transform `VerifyMissionCounterReached` (`counter` the row id, `value` the least total) in a verify action list. It
  reads the all-time total (`totalValue`), whatever the scope of the groups that use the counter. A client cannot
  raise a counter itself, so the check holds as long as the counter rises only in the transactions of the actions it
  counts.

## Verified missions

- GS2 checks a `VerifiedMission` only when the player receives it: it runs the row's `verifyActions`, and gives the
  rewards when every one of them passes. It records no completion for it, so the type has no `completed`. A row
  whose `verifyActions` is empty can be received by anyone at any time.
- Put the conditions in `verifyActions` and the rewards in `completeAcquireActions` with an overlay of
  `VerifiedMission`, giving the values the conditions read as properties of your own. For example, with
  `foundation-economy-inventory` and `foundation-economy-currency` declared as dependencies:

  ```ts
  const VerifiedMission = defineOverlayDomainType("VerifiedMission", mission.overlay("VerifiedMission"), {
    properties: {
      potions: PT.int64().assetDelivery().required(),
      rewardCoins: PT.int32().assetDelivery().required(),
    },
    actionPropertyTransforms: prop => [
      {
        targetProperty: "verifyActions",
        mode: "append",
        ...inventory.transformCall("VerifyItemCountReached", {
          itemName: { kind: "static", value: "potion" },
          count: prop("potions"),
        }),
      },
      {
        targetProperty: "completeAcquireActions",
        mode: "append",
        ...currency.transformCall("DepositFreeCurrency", {
          slot: { kind: "static", value: 0 },
          count: prop("rewardCoins"),
        }),
      },
    ],
  });
  ```

  and a row such as `instance(VerifiedMission, "potions10", { missionCollection: "career", potions: 10, rewardCoins:
  100 })`.
- Verify transforms of the standard packages that fit a mission:
  - this package's `VerifyMissionCounterReached` (`counter`, `value`): the counter's all-time total is at least
    `value`, such as "cleared 100 quests" in a group whose own counter missions count something else;
  - `foundation-economy-inventory`'s `VerifyItemCountReached` (`itemName`, `count`): the player owns at least `count`
    of the item;
  - `micro-liveops-ranking`'s `VerifyRankingScoreReached` (`ranking`, `season`, `score`): the player's score in that
    season is at least `score`;
  - `foundation-economy-character`'s `VerifyCharacterLevelReached` (`propertyId`, `level`): a character's level is at
    least `level`. A character is the player's own item set, so give `propertyId` as
    `{ kind: "placeholder", value: "#{propertyId}:level" }` and have the game send the character's `propertyId` in
    the `config` of `Receive` (key `propertyId`).
- The overlay attaches one transform per action property, and every `VerifiedMission` row gets it. For missions whose
  conditions are of different kinds (one an item count, another a level), bundle the checks in one verify transform of
  your own whose delegation outputs call each check under a condition that leaves out the checks a row does not use
  ("Bundling several actions" in the REFERENCE.md of `gs2-studio-dsl`). GS2 takes up to 10 verify actions per task.
- A group's `schedule` does not limit its `VerifiedMission` rows, and the package does not deploy it on their tasks:
  GS2 checks the period only when a counter rises, so a verified mission can be received whenever its conditions pass,
  inside the period or not. To limit one to a
  period, its conditions must check the period themselves; no standard package has a transform for that yet.
- In a group that resets, a verified mission can be received again after each reset while its conditions still pass:
  a daily group's "own 10 potions" pays every day the player still owns them. Put a one-time reward in a `notReset`
  group.
- Counter and verified missions may share a group. Code generated by GS2 Studio 2026.12.28 or later tells them apart by
  the task's `verifyCompleteType`: `MissionListHandler` and `MissionCollection`'s `GetMissions()` list only counter
  missions, and `VerifiedMissionListHandler` and `GetVerifiedMissions()` only verified ones. Code generated by an earlier
  Studio lists every task of a group in both, so with it keep verified missions in groups of their own.

## In the game

- Claim a task's rewards with the generated method `Receive` of the `Mission` row. It takes no argument, so a
  button can call it: the package has none, so add a `UiItem.buttonAction` on `Mission` in your own package, as the
  live demo's `ReceiveButton` does. GS2 refuses to claim a task that is not complete, or one already claimed.
- Claim a verified mission with the generated method `Receive` of the `VerifiedMission` row, such as from a
  `UiItem.buttonAction` on `VerifiedMission` in your own package.
  Neither GS2 nor the row says beforehand whether the conditions pass: show them from the game's own rows (an
  item's count, a character's level, a ranking's score), or let the player press and show the refusal. When a
  condition fails, `Receive` fails with that check's error and nothing is received: a `BadRequestException` whose
  error code is, for example, `inventory.simpleItem.count.error.less` (too few of the item),
  `experience.status.rankValue.error.less` (the level is below `level`) or
  `ranking2.globalRankingScore.score.error.less` (the score is below `score`), or a `NotFoundException`
  (`ranking2.globalRankingScore.globalRankingScore.error.notFound`) for a player with no score in that season. A
  mission already received fails with `mission.complete.task.error.alreadyReceived` while its conditions still pass,
  so tell a received mission by its `received`, not by the error.
- `MissionCollection` also has a generated `Receive(missionTaskNames, config)`, which claims the tasks of the group
  whose row ids you pass in `missionTaskNames`. A button cannot fill that list: call it from code, with the ids of
  the completed tasks not yet claimed. It runs the conditions of every verified mission in the list in one GS2
  transaction, so one failing condition refuses the whole claim.
- A `Mission` row's `completed` and `received` say whether the player completed and claimed the task;
  `MissionCompletedActiveToggle` and `MissionReceivedActiveToggle` follow them. A `VerifiedMission` row's `received`
  says whether the player claimed it, and `VerifiedMissionReceivedActiveToggle` follows it. A `MissionCounter` row's
  `todayValue`, `weeklyValue`, `monthlyValue` and `totalValue` are the counter's values, shown by the package's
  labels (`MissionCounterTotalValueLabel` and the others).
- When a group next resets is its `nextResetAt`. Place a `MissionCollectionHandler` whose `_id` is the group's row
  id and put `MissionCollectionNextResetCountdown` below it to show the time left. GS2 returns it for a player who has
  completed nothing yet too. A group whose `scope` is `notReset` never resets, and GS2 gives it a time in 2099: do not
  show a countdown for it.
  A `MissionCollectionListHandler` whose `_axis` is `MissionMissionMaster` reads it for every group (code generated
  by GS2 Studio 2026.12.29 or later; earlier releases leave it unset there), and one whose `_axis` is
  `MissionMissionUser` lists only the groups GS2 has a record of for the player. Put the countdown below the handler
  of the one row all the same, as the next point says.
- GS2 works `nextResetAt` out when it returns the row, so it is the value of the time the row was read: passing it
  changes no row. The package's `NextResetCountdown` reads the group again when it reaches zero (`invalidateAtZero`),
  once for each `nextResetAt`, also when it is shown again after the time has passed, and a little later again while
  GS2 still answers with the time just passed. Place it below the `MissionCollectionHandler`, not a list's row, and
  write no script that calls `Invalidate()` (remove one written for an earlier version). To catch the reset when it
  happens, put the countdown on a GameObject that stays active. Do not call `Invalidate()` or `Reload()` after a
  claim: the handlers follow the result of `Receive`.
