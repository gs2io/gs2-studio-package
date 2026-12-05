# micro-economy-quest

Quests a player starts and clears. `Quest` rows sit in a `QuestCollection` (a GS2 quest group); `Progress` is the
player's one quest in progress.

## In the DSL

- The package ships no quest. Author a `QuestCollection` row and the `Quest` rows in it, with
  `instance(quest.type("QuestCollection"), "<id>", {})` and `instance(quest.type("Quest"), "<id>", { collection:
  "<collection id>" })`, or with an overlay of `Quest` when you add properties to it (a display name, a cost, a
  reward). A `Quest` row id is the GS2 quest model name.
- Costs and rewards are action lists. Append them in an overlay with `actionPropertyTransforms`:
  - `consumeActions` run when the quest starts, in the same GS2 transaction as the start: when GS2 refuses one (too
    little stamina), the quest does not start. A stamina cost is `foundation-economy-energy`'s `ConsumeEnergy`.
  - `completeAcquireActions` run on every clear, the first one included; `firstCompleteAcquireActions` run only on the
    first clear, in addition. Coins are `foundation-economy-currency`'s `DepositFreeCurrency`.
- A quest that opens after others: list their row ids in `premiseQuests`, such as `premiseQuests: ["quest1"]` on
  `quest2`. They must be quests of the same `QuestCollection`. GS2 refuses to start the quest (a `BadRequest` on
  `premiseQuestNames`) while any of them is not completed, so a player cannot skip one by calling Start from a
  modified client. Without `premiseQuests`, hiding the quest in the game until the others are cleared does not stop
  such a start. The refusal reaches the Start button's `OnFailed`.
- A limited-time quest: the period belongs to the collection (`QuestCollection.schedule`,
  `ref<foundation-economy-schedule:Schedule>`), not to `Quest`, and holds for every quest in it. Give the quest a
  collection of its own: declare `foundation-economy-schedule`, author a `Schedule` row, such as
  `instance(schedule.type("Schedule"), "winter_event", { scheduleType: "absolute", repeatType: "always", startAt:
  "2026-11-30T15:00:00Z", endAt: "2026-12-31T15:00:00Z" })`, a collection with `schedule: "winter_event"`, and the
  quest with `collection` set to it. The game must list that collection too.
- The collection's `schedule` reaches the game with the generated code's delivered values, as a mission group's and a
  gacha's do: a `QuestCollectionListByScheduleHandler` lists the collections of one schedule. Up to 0.0.3 it was never
  written and that list stayed empty; regenerate the Unity code after updating.
- Outside the period GS2 refuses to start the collection's quests: `QuestStartButton` fails with the error code
  `quest.questModel.schedule.error.notInSchedule` and spends nothing. Nothing in the generated UI knows the time, so
  the button cannot be disabled before it is pressed: show the refusal by that code (see the Unity guide's notes on a
  failed action).
- GS2 checks the period only when a quest starts. The collection and its quests are listed outside the period too
  (before and after it), so the game hides or closes them by the period itself. A quest started inside the period can
  be completed or failed after the period has ended, so a player is never left with a progress GS2 refuses to end.

## In the game

- Use the package's buttons; do not write Start, Complete and Fail calls:
  - `QuestStartButton` (surface key `StartButton` on `Quest`) starts its quest. Put it below a
    `QuestListItemHandler` in the item prefab of a `QuestListHandler` whose Inspector field `_collection` is the
    collection, or below a `QuestHandler` with `_id` and `_collection` set. To switch collections while the game runs,
    call the list's `SetScope(...)`.
  - `ProgressCompleteButton` (surface key `CompleteButton` on `Progress`) clears the quest in progress. Put it below a
    `ProgressHandler`, which needs no row id: `Progress` is single entry and its row is `"progress"`.
  - `ProgressFailButton` (surface key `FailButton` on `Progress`) ends the quest in progress as failed, so GS2 grants
    the quest's failure rewards instead of its clear rewards. Put it below the same `ProgressHandler`.
- GS2 refuses a second start while a quest is in progress (`quest.progress.progress.error.alreadyExists`). Allow
  Start only while none is, in one of two ways:
  - an `interactable` on `Quest` with
    `UiCond.not(UiCond.truthy(UiSource.rowProp(quest.type("Progress"), "progress", "inProgress")))`, which disables
    the button; add the other conditions of the start, such as enough stamina, with `UiCond.and`;
  - `ProgressIdleActiveToggle`, which shows its `_activeWhenTrue` targets (the list, or the panel around it) only
    while no quest is in progress. Put the toggle on a GameObject that stays active, never on a target it hides.

  A player who never started a quest still has the `"progress"` row, with `inProgress` `false`, once the
  `ProgressHandler` has loaded.
- Show the quest in progress with `ProgressRunningActiveToggle`, on a GameObject that stays active, with what shows
  it, the `ProgressCompleteButton` included, in its `_activeWhenTrue`.
- `Progress.quest` holds the quest's id, not its name. To show the name, place a `QuestHandler` with your name label
  below it, and point it at the quest in progress from a small script: on the `ProgressHandler`'s `Updated` while
  `InProgress` is true, call `questHandler.SetKeys(progress.Quest.Value, progress.QuestCollection.Value)`. Run it
  once from `OnEnable` with the handler's `Model` too, as the row may have loaded before.
