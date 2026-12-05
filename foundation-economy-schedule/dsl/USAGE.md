# foundation-economy-schedule

Periods other packages open and close things by, kept by GS2-Schedule in the namespace `Schedule`. A `Schedule` row
is one period (a GS2 schedule event; its id is the event name), and a `Trigger` row is one per-player trigger that a
relative schedule starts from. Other packages refer to a `Schedule` row by its id, such as a quest group's, a
mission group's or a gacha's `schedule`.

## In the DSL

- The package ships no row. Author one `Schedule` row per period:
  - `scheduleType: "absolute"` with `startAt` and `endAt`, the same period for every player, such as
    `instance(schedule.type("Schedule"), "winter_event", { scheduleType: "absolute", repeatType: "always", startAt:
    "2026-11-30T15:00:00Z", endAt: "2026-12-31T15:00:00Z" })`. Both are required; for a period with no end, give
    `endAt` a time far ahead (GS2 accepts up to `3000-01-01T00:00:00Z`);
  - `scheduleType: "relative"` with `trigger`, the name of a trigger: the period starts for a player when the trigger
    is fired for them and ends when it expires.
- `repeatType` narrows the period further: `always` keeps it open from start to end, `daily`, `weekly` and
  `monthly` open it only between `beginHour` and `endHour` (and the days), and `custom` alternates `activeDays` and
  `inactiveDays` from `anchorTimestamp`.
- Every time is UTC: `startAt` and `endAt`, `beginHour` and `endHour`, and the weekdays and days of the month too, so
  midnight in Japan is hour 15 of the day before (a Monday in Japan from 0:00 is `sunday` from hour 15). A period
  includes its start and ends just before its end: `endAt: "2026-12-31T15:00:00Z"` closes it at midnight on January 1
  in Japan.
- Fire a trigger for the player with the transform `PullTrigger` (`trigger`, `ttlSeconds`, how long the period lasts),
  extend it with `TriggerSchedule` and remove it with `ClearTrigger`, from an action of your own such as an
  exchange's actions.

## In the game

- A `ScheduleHandler` (one row) needs, besides `_id`, its `_trigger` field and a script's call to `SetSdkKeys(...)`
  with the trigger's name, and it loads nothing until both are set. It asks for them for an absolute schedule too,
  which has no trigger. To show the schedules that are open now, use a `ScheduleListHandler`, which needs neither.
- The handlers read a schedule only while it is open. Outside its period, before it starts or after it ends, GS2
  leaves the event out of the list and answers a read of it with not found, so the row, `startAt` and `endAt`
  included, does not load: a
  `SchedulePeriodLabel` cannot show when an event that has not started yet begins.
- To show when an event starts or ended, use one of these:
  - Write the same times again on the type that shows them, such as properties `opensAt` and `closesAt` of your own
    overlay of the quest group, and show those. Change both when the period moves.
  - From the game's code, read the event with `isInSchedule: false`, which GS2 answers outside the period too:
    `await gs2.Schedule.Namespace("Schedule").Me(session).Event("<row id>", isInSchedule: false).ModelAsync()`
    (`AbsoluteBegin` and `AbsoluteEnd` are UNIX milliseconds), where `gs2` is
    `Gs2.Unity.Util.Gs2ClientHolder.Instance.Gs2`.
- `SchedulePeriodLabel` writes `startAt` and `endAt` in UTC as `yyyy-MM-dd HH:mm`, with no zone, and has no option
  for another time zone. To show the player's local time, wire `ScheduleStartAtValue` and `ScheduleEndAtValue`
  (`UnityEvent<DateTime>`, in UTC) to a script of the game that converts them to local time and writes the text.
- A `Trigger` row is a trigger the player has: `triggered`, `triggeredAt` and `expiresAt`. Place a `TriggerHandler`
  whose `_id` is the trigger's name, and pass the same name with `SetSdkKeys(...)`.
