import {
  ActionProgram,
  Bind,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUserDataResource,
  dependencyPackage,
  PT,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import scheduleSurface from "../../foundation-economy-schedule/dsl/dependency-surface.json";

import usageNotes from "./USAGE.md?raw";

const schedule = dependencyPackage(scheduleSurface);

const IdleReward = defineDomainType("IdleReward", {
  properties: {
    acquireActions: PT.listOf(PT.acquireAction()).masterData().required(),
  },
  localizedDisplay: {
    ja: { label: "放置報酬", description: "放置時間に応じて付与する報酬アクションを設定します。" },
    en: {
      label: "Idle reward",
      description: "Defines reward actions granted for accumulated idle time.",
    },
  },
  localizedProperties: {
      id: jaEnId("放置報酬", "idle reward"),
      acquireActions: jaEnField(
        "獲得アクション",
        "Acquire actions",
        "放置報酬として実行する獲得アクションです。",
        "Acquire actions executed as idle rewards."
      ),
    },
});

const IdleStatus = defineDomainType("IdleStatus", {
  singleEntry: true,
  properties: {
    rewardIntervalMinutes: PT.int32().masterData().required(),
    defaultMaximumIdleMinutes: PT.int32().masterData().required(),
    // The SDK's category model has no reset mode, so the generated code can only read it from the asset.
    rewardResetMode: PT.enum("Reset", "CarryOver").assetDelivery(),
    idlePeriodSchedule: PT.ref(schedule.type("Schedule")).assetDelivery(),
    receivePeriodSchedule: PT.ref(schedule.type("Schedule")).assetDelivery(),
    currentIdleMinutes: PT.int32().userData().required(),
    nextRewardsAt: PT.timestamp().userData().required(),
    maximumIdleMinutes: PT.int32().userData().required(),
  },
  localizedDisplay: {
    ja: { label: "放置状況", description: "プレイヤーの放置開始時刻と受け取り状況を管理します。" },
    en: {
      label: "Idle status",
      description: "Tracks when a player's idle period began and the associated claim state.",
    },
  },
  localizedProperties: {
      id: jaEnId("放置状況", "idle status"),
      rewardIntervalMinutes: jaEnField(
        "報酬間隔",
        "Reward interval",
        "放置報酬を積み上げる間隔です。",
        "Interval at which idle rewards accumulate.",
        { ja: "分", en: "minutes" }
      ),
      defaultMaximumIdleMinutes: jaEnField(
        "初期放置上限",
        "Initial idle limit",
        "新規プレイヤーに適用する放置時間の上限です。",
        "Initial maximum idle duration for a new player.",
        { ja: "分", en: "minutes" }
      ),
      rewardResetMode: jaEnField(
        "端数時間の扱い",
        "Leftover time",
        "報酬を受け取ったときに、報酬間隔に満たない時間をどうするかです。Reset は捨て、CarryOver は次の報酬へ持ち越します。空のときは Reset です。",
        "What happens to the minutes short of a full reward interval when the player receives. Reset drops them; CarryOver counts them toward the next reward. Empty means Reset."
      ),
      idlePeriodSchedule: jaEnField(
        "蓄積期間",
        "Idle period",
        "放置時間がたまる期間のスケジュールです。期間が終わると増えなくなります。空のときはいつでもたまります。",
        "Schedule during which idle time builds up. It stops growing when the period ends. Empty means it always builds up."
      ),
      receivePeriodSchedule: jaEnField(
        "受取期間",
        "Receive period",
        "放置報酬を受け取れる期間のスケジュールです。空のときはいつでも受け取れます。",
        "Schedule during which the player can receive the rewards. Empty means they can be received at any time."
      ),
      currentIdleMinutes: jaEnField(
        "現在の放置時間",
        "Current idle duration",
        "現在までに蓄積した放置時間です。",
        "Idle duration accumulated so far.",
        { ja: "分", en: "minutes" }
      ),
      nextRewardsAt: jaEnField(
        "次回報酬日時",
        "Next reward time",
        "次の放置報酬が確定する日時です。",
        "Time when the next idle reward becomes available."
      ),
      maximumIdleMinutes: jaEnField(
        "現在の放置上限",
        "Current idle limit",
        "プレイヤーに適用されている放置時間の上限です。",
        "Current maximum idle duration applied to the player.",
        { ja: "分", en: "minutes" }
      ),
    },
});

const CategoryModel = defineMasterDataResource({
  model: GS2.idle.CategoryModel,
  mount: IdleStatus,
  bindings: {
      defaultMaximumIdleMinutes: Bind.domainProperty(
        Source.direct(IdleStatus, "defaultMaximumIdleMinutes")
      ),
      name: Bind.static("Idle"),
      rewardIntervalMinutes: Bind.domainProperty(
        Source.direct(IdleStatus, "rewardIntervalMinutes")
      ),
      rewardResetMode: Bind.domainProperty(Source.direct(IdleStatus, "rewardResetMode")),
    },
  grnFieldMounts: [
    { parameterName: "idlePeriodScheduleId", mountedResource: schedule.resourceId("schedule.Namespace"), keyMappings: [
      { grnKeyName: "namespaceName", sourceKeyName: "namespaceName" },
    ] },
    { parameterName: "receivePeriodScheduleId", mountedResource: schedule.resourceId("schedule.Namespace"), keyMappings: [
      { grnKeyName: "namespaceName", sourceKeyName: "namespaceName" },
    ] },
  ],
  grnKeyBindings: [
    { parameterName: "idlePeriodScheduleId", keyName: "eventName", directive: Bind.domainProperty(Source.direct(IdleStatus, "idlePeriodSchedule")) },
    { parameterName: "receivePeriodScheduleId", keyName: "eventName", directive: Bind.domainProperty(Source.direct(IdleStatus, "receivePeriodSchedule")) },
  ],
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
  model: GS2.idle.AcquireActionList,
  mount: IdleReward,
  bindings: {},
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
  model: GS2.transaction.AcquireAction,
  mount: IdleReward,
  actionProgram: ActionProgram.domainProperty(
                Source.parent(Source.direct(IdleReward, "acquireActions"))
              ),
}),
    ],
  },
}),
    ],
  },
});

export const foundationEconomyIdle = definePackage({
  id: "foundation-economy-idle",
  version: "0.0.2",
  usageNotes,
  display: {
    ja: { label: "放置報酬", description: "遊んでいない間にたまる放置報酬を計算・付与します。" },
    en: {
      label: "Idle Rewards",
      description: "Accrues and grants rewards that build up while the player is away.",
    },
  },
  dependencies: {
    "foundation-economy-schedule": "github:gs2io/gs2-studio-package",
  },
  domainTypes: [IdleReward, IdleStatus],
  delegatedActions: [
    { target: IdleStatus, methodName: "Receive", action: { targetActionKey: "Gs2Idle:CategoryModel.Receive", targetResource: CategoryModel } },
  ],
  masterDataResources: [
    defineMasterDataResource({
  model: GS2.idle.Namespace,
  bindings: {
        logSetting: Bind.null(),
        name: Bind.static("Idle"),
        ...Bind.nulls("overrideAcquireActionsScriptId", "receiveScript"),
        // Auto-run executes the reward transaction; atomic commit keeps the idle reset and payout together.
        transactionSettingV2: transactionSettingV2(),
      },
  children: [
    CategoryModel,
  ],
}),
  ],
  userDataResources: [
    defineUserDataResource({
  model: GS2.idle.Status,
  linkedMaster: CategoryModel,
  bindings: {
        categoryName: Bind.skip(),
        idleMinutes: Bind.domainProperties([Source.direct(IdleStatus, "currentIdleMinutes")]),
        maximumIdleMinutes: Bind.domainProperties([
          Source.direct(IdleStatus, "maximumIdleMinutes"),
        ]),
        nextRewardsAt: Bind.domainProperties([Source.direct(IdleStatus, "nextRewardsAt")]),
        statusId: Bind.skip(),
        userId: Bind.skip(),
      },
}),
  ],
});
