import {
  ActionProgram,
  Arg,
  Bind,
  Cond,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  dependencyPackage,
  OutputMap,
  PT,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import characterSurface from "../../foundation-economy-character/dsl/dependency-surface.json";

import scheduleSurface from "../../foundation-economy-schedule/dsl/dependency-surface.json";

import dictionarySurface from "../../foundation-economy-character-dictionary/dsl/dependency-surface.json";

import usageNotes from "./USAGE.md?raw";

const character = dependencyPackage(characterSurface);

const dictionary = dependencyPackage(dictionarySurface);

const schedule = dependencyPackage(scheduleSurface);

const Character = character.type("Character");

const Schedule = schedule.type("Schedule");

const GachaRarity = defineDomainType("GachaRarity", {
  localizedDisplay: {
    ja: {
      label: "レアリティ",
      description: "ガチャのレアリティ区分と対象キャラクターを設定します。",
    },
    en: {
      label: "Rarity",
      description: "Defines a gacha rarity tier and the characters assigned to it.",
    },
  },
  localizedProperties: {
    id: jaEnId("ガチャレアリティ", "gacha rarity"),
  },
});

const CharacterRate = defineDomainType("CharacterRate", {
  properties: {
    rarity: PT.ref(GachaRarity).assetDelivery().required(),
    character: PT.ref(Character).assetDelivery().required(),
    weight: PT.int32().assetDelivery().required(),
  },
  compositeKey: ["rarity", "character"],
  localizedDisplay: {
    ja: {
      label: "キャラクター排出率",
      description: "レアリティ内で各キャラクターが排出される比率を設定します。",
    },
    en: {
      label: "Character rate",
      description: "Configures each character's draw weight within a rarity tier.",
    },
  },
  localizedProperties: {
      id: jaEnId("キャラクター排出率", "character draw rate"),
      rarity: jaEnField(
        "レアリティ",
        "Rarity",
        "このキャラクターが属するガチャレアリティです。",
        "Gacha rarity this character belongs to."
      ),
      character: jaEnField(
        "キャラクター",
        "Character",
        "排出対象にするキャラクターです。",
        "Character included in the draw pool."
      ),
      weight: jaEnField(
        "抽選重み",
        "Draw weight",
        "同じレアリティ内でこのキャラクターが選ばれる相対的な重みです。",
        "Relative weight used to draw this character within its rarity."
      ),
    },
});

const GachaRarityRate = defineDomainType("GachaRarityRate", {
  properties: {
    gacha: PT.ref(() => Gacha).assetDelivery().required(),
    rarity: PT.ref(GachaRarity).assetDelivery().required(),
    weight: PT.int32().assetDelivery().required(),
  },
  compositeKey: ["gacha", "rarity"],
  localizedDisplay: {
    ja: {
      label: "レアリティ排出率",
      description: "ガチャで各レアリティが選ばれる排出率を設定します。",
    },
    en: {
      label: "Rarity rate",
      description: "Configures the draw rate for each rarity tier in a gacha.",
    },
  },
  localizedProperties: {
      id: jaEnId("レアリティ排出率", "rarity draw rate"),
      gacha: jaEnField(
        "対象ガチャ",
        "Gacha",
        "この排出率を適用するガチャです。",
        "Gacha to which this rarity rate applies."
      ),
      rarity: jaEnField(
        "レアリティ",
        "Rarity",
        "排出率を設定するガチャレアリティです。",
        "Gacha rarity whose rate is configured."
      ),
      weight: jaEnField(
        "抽選重み",
        "Draw weight",
        "このレアリティが選ばれる相対的な重みです。",
        "Relative weight used to draw this rarity."
      ),
    },
});

const Gacha = defineDomainType("Gacha", {
  properties: {
    schedule: PT.ref(Schedule).assetDelivery(),
    consumeActions: PT.listOf(PT.consumeAction()).masterData().required(),
    drawAcquireActions: PT.listOf(PT.acquireAction()).masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "ガチャ",
      description: "ガチャの開催内容、抽選回数、消費通貨、排出テーブルを設定します。",
    },
    en: {
      label: "Gacha",
      description: "Defines a gacha's availability, draw count, currency cost, and prize table.",
    },
  },
  localizedProperties: {
      id: jaEnId("ガチャ", "gacha"),
      schedule: jaEnField(
        "開催スケジュール",
        "Availability schedule",
        "このガチャを開催するスケジュールです。",
        "Schedule during which this gacha is available."
      ),
      consumeActions: jaEnField(
        "1回の抽選コスト",
        "Draw costs",
        "ガチャを1回実行するときの消費アクションです。",
        "Consume actions executed for one gacha draw."
      ),
      drawAcquireActions: jaEnField(
        "抽選ごとの追加付与",
        "Acquire actions per draw",
        "ガチャを1回引くたびに、抽選と同じトランザクションで実行する獲得アクションです。ミッションカウンターの加算やおまけの付与に使います。",
        "Acquire actions executed in the same transaction as each draw, such as raising a mission counter or granting a bonus."
      ),
    },
});

// A draw table that is never sold by itself. It is a type of its own because a resource mounted on a type makes an entry
// for every row of it: a Gacha row always gets its own display item.
const GachaPool = defineDomainType("GachaPool", {
  localizedDisplay: {
    ja: {
      label: "確定枠の抽選",
      description:
        "単体では売らない抽選です。売り方の確定枠（SR 以上 1 回など）で引きます。レアリティの重みは確定枠のレアリティ排出率で設定します。",
    },
    en: {
      label: "Guaranteed pool",
      description:
        "A draw that is never sold by itself, for the guaranteed draws of an offer, such as one draw of SR or above. Its pool rarity rates weight its rarities.",
    },
  },
  localizedProperties: {
    id: jaEnId("確定枠の抽選", "guaranteed pool"),
  },
});

const GachaPoolRarityRate = defineDomainType("GachaPoolRarityRate", {
  properties: {
    pool: PT.ref(GachaPool).assetDelivery().required(),
    rarity: PT.ref(GachaRarity).assetDelivery().required(),
    weight: PT.int32().assetDelivery().required(),
  },
  compositeKey: ["pool", "rarity"],
  localizedDisplay: {
    ja: {
      label: "確定枠のレアリティ排出率",
      description: "確定枠の抽選で各レアリティが選ばれる排出率を設定します。",
    },
    en: {
      label: "Pool rarity rate",
      description: "Configures the draw rate for each rarity tier in a guaranteed pool.",
    },
  },
  localizedProperties: {
    id: jaEnId("確定枠のレアリティ排出率", "pool rarity draw rate"),
    pool: jaEnField(
      "確定枠の抽選",
      "Guaranteed pool",
      "この排出率を適用する確定枠の抽選です。",
      "Guaranteed pool to which this rarity rate applies."
    ),
    rarity: jaEnField(
      "レアリティ",
      "Rarity",
      "排出率を設定するガチャレアリティです。",
      "Gacha rarity whose rate is configured."
    ),
    weight: jaEnField(
      "抽選重み",
      "Draw weight",
      "このレアリティが選ばれる相対的な重みです。",
      "Relative weight used to draw this rarity."
    ),
  },
});

// The draws an offer gives are what the game shows for it, so the game reads them from the row's asset.
const GachaOffer = defineDomainType("GachaOffer", {
  properties: {
    gacha: PT.ref(Gacha).assetDelivery().required(),
    drawCount: PT.int32().assetDelivery().required(),
    guaranteedPool: PT.ref(GachaPool).assetDelivery(),
    guaranteedCount: PT.int32().assetDelivery().requiredWhen(Cond.isSet("guaranteedPool")),
    schedule: PT.ref(Schedule).assetDelivery(),
    consumeActions: PT.listOf(PT.consumeAction()).masterData().required(),
    acquireActions: PT.listOf(PT.acquireAction()).masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "ガチャの売り方",
      description:
        "ガチャの売り方（10 連、1 日 1 回の割引、チケットなど）です。1 回の購入で引く回数・確定枠・支払いを設定します。",
    },
    en: {
      label: "Gacha offer",
      description:
        "One way to sell a gacha, such as ten draws at once, a daily discount or a ticket: the draws one purchase gives, its guaranteed draws and its cost.",
    },
  },
  localizedProperties: {
    id: jaEnId("ガチャの売り方", "gacha offer"),
    gacha: jaEnField(
      "ガチャ",
      "Gacha",
      "引くガチャです。そのガチャの 1 回の抽選コストと抽選ごとの追加付与は、この売り方では実行しません。",
      "Gacha to draw. Its draw costs and acquire actions per draw do not run for this offer."
    ),
    drawCount: jaEnField(
      "抽選回数",
      "Draw count",
      "1 回の購入でガチャを引く回数です。1 以上にします。",
      "Number of draws of the gacha one purchase gives. Set 1 or more."
    ),
    guaranteedPool: jaEnField(
      "確定枠の抽選",
      "Guaranteed pool",
      "確定枠で引く抽選です（SR 以上だけの抽選など）。空なら確定枠はありません。",
      "Pool of the guaranteed draws, such as one of SR or above. While it is empty, the offer has no guaranteed draw."
    ),
    guaranteedCount: jaEnField(
      "確定枠の回数",
      "Guaranteed draw count",
      "1 回の購入で確定枠の抽選を引く回数です。確定枠の抽選を選んだら 1 以上にします。",
      "Number of draws of the guaranteed pool one purchase gives. Set 1 or more when a guaranteed pool is chosen."
    ),
    schedule: jaEnField(
      "販売期間",
      "Sales period",
      "この売り方で売る期間のスケジュールです。空ならいつでも買えます。ガチャ自身の開催スケジュールはこの売り方には効かないので、期間のあるガチャの売り方には同じスケジュールを入れます。",
      "Schedule during which this offer is sold. While it is empty, the offer can be bought at any time. The gacha's own schedule does not apply to the offer, so give an offer of a gacha with a period the same schedule."
    ),
    consumeActions: jaEnField(
      "購入のコスト",
      "Purchase costs",
      "1 回の購入で実行する消費アクションです。通貨・チケットの消費や購入回数の上限に使います。",
      "Consume actions executed for one purchase, such as spending currency or a ticket, or a purchase limit."
    ),
    acquireActions: jaEnField(
      "購入ごとの追加付与",
      "Acquire actions per purchase",
      "1 回の購入で、抽選と同じトランザクションで実行する獲得アクションです。ガチャの抽選ごとの追加付与は実行されないので、天井のポイントやミッションのカウンターは、引く回数の合計をここで渡します。",
      "Acquire actions executed in the same transaction as the draws of one purchase. The gacha's acquire actions per draw do not run, so give the total for all the draws here, such as pity points or a mission counter."
    ),
  },
});

// A gacha's lottery leaves its metadata to the composite-key sidecar a game's overlay may need; the pools' lotteries in the
// same lottery list carry their own fixed metadata, by which generated lists tell the two apart.
const LotteryModel = defineMasterDataResource({
  model: GS2.lottery.LotteryModel,
  mount: Gacha,
  bindings: {
      name: Bind.domainProperty(Source.direct(Gacha, "id")),
      prizeTableName: Bind.domainProperty(Source.direct(Gacha, "id")),
      method: Bind.static("prize_table"),
      mode: Bind.static("normal"),
    },
});

const RarityPrizeTable = defineMasterDataResource({
  model: GS2.lottery.PrizeTable,
  mount: GachaRarity,
  bindings: {
      name: Bind.domainProperty(Source.direct(GachaRarity, "id")),
    },
  arrayChildren: {
    prizes: [
      defineMasterDataResource({
  model: GS2.lottery.Prize,
  mount: CharacterRate,
  bindings: {
          type: Bind.static("action"),
          prizeId: Bind.domainProperty(Source.direct(CharacterRate, "id")),
          weight: Bind.domainProperty(Source.direct(CharacterRate, "weight")),
        },
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
  model: GS2.transaction.AcquireAction,
  mount: CharacterRate,
  actionProgram: ActionProgram.transform(
                "foundation-economy-character",
                character.transformId("AcquireCharacter"),
                [
                  Arg.domainProperty(
                    "character",
                    Source.parent(Source.direct(CharacterRate, "character"))
                  ),
                  Arg.static("count", 1),
                ]
              ),
}),
      defineMasterDataResource({
  model: GS2.transaction.AcquireAction,
  mount: CharacterRate,
  actionProgram: ActionProgram.transform(
                "foundation-economy-character-dictionary",
                dictionary.transformId("MarkCharacterDictionary"),
                [
                  Arg.domainProperty(
                    "character",
                    Source.parent(Source.direct(CharacterRate, "character"))
                  ),
                ]
              ),
}),
    ],
  },
}),
    ],
  },
});

const PrizeTable = defineMasterDataResource({
  model: GS2.lottery.PrizeTable,
  mount: Gacha,
  bindings: {
      name: Bind.domainProperty(Source.direct(Gacha, "id")),
    },
  arrayChildren: {
    prizes: [
      defineMasterDataResource({
  model: GS2.lottery.Prize,
  mount: GachaRarityRate,
  bindings: {
          type: Bind.static("prize_table"),
          prizeId: Bind.domainProperty(Source.direct(GachaRarityRate, "id")),
          prizeTableName: Bind.domainProperty(Source.direct(GachaRarityRate, "rarity")),
          weight: Bind.domainProperty(Source.direct(GachaRarityRate, "weight")),
        },
}),
    ],
  },
});

const PoolLotteryModel = defineMasterDataResource({
  model: GS2.lottery.LotteryModel,
  mount: GachaPool,
  bindings: {
    name: Bind.domainProperty(Source.direct(GachaPool, "id")),
    metadata: Bind.static("gachaPool"),
    prizeTableName: Bind.domainProperty(Source.direct(GachaPool, "id")),
    method: Bind.static("prize_table"),
    mode: Bind.static("normal"),
  },
});

const PoolPrizeTable = defineMasterDataResource({
  model: GS2.lottery.PrizeTable,
  mount: GachaPool,
  bindings: {
    name: Bind.domainProperty(Source.direct(GachaPool, "id")),
  },
  arrayChildren: {
    prizes: [
      defineMasterDataResource({
        model: GS2.lottery.Prize,
        mount: GachaPoolRarityRate,
        bindings: {
          type: Bind.static("prize_table"),
          prizeId: Bind.domainProperty(Source.direct(GachaPoolRarityRate, "id")),
          prizeTableName: Bind.domainProperty(Source.direct(GachaPoolRarityRate, "rarity")),
          weight: Bind.domainProperty(Source.direct(GachaPoolRarityRate, "weight")),
        },
      }),
    ],
  },
});

// Draws `count` prizes of the gacha's table in one action; the gacha's own cost and acquire actions per draw do not run.
const DrawGacha = defineActionTransform("DrawGacha", {
  category: "acquire",
  parameters: {
    gacha: { type: PT.ref(Gacha) },
    count: { type: PT.int32() },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Lottery:DrawByUserId",
      resource: () => LotteryModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        lotteryName: OutputMap.parameter("gacha"),
        userId: OutputMap.placeholder("#{userId}"),
        count: OutputMap.parameter("count"),
        config: OutputMap.static(null),
      },
    },
  ],
});

// Draws `count` prizes of the pool's table, and nothing for a row that names no pool.
const DrawGachaPool = defineActionTransform("DrawGachaPool", {
  category: "acquire",
  parameters: {
    pool: { type: PT.ref(GachaPool), required: false },
    count: { type: PT.int32(), required: false },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Lottery:DrawByUserId",
      resource: () => PoolLotteryModel,
      conditions: [{ sourceParameter: "pool", operator: "neq", value: "" }],
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        lotteryName: OutputMap.parameter("pool"),
        userId: OutputMap.placeholder("#{userId}"),
        count: OutputMap.parameter("count"),
        config: OutputMap.static(null),
      },
    },
  ],
});

// A gacha's sales item leaves its metadata to the composite-key sidecar a game's overlay may need; the offers' display items
// in the same showcase carry their own fixed metadata, by which generated lists tell the two apart.
const DisplayItem = defineMasterDataResource({
  model: GS2.showcase.DisplayItem,
  mount: Gacha,
  bindings: {
      displayItemId: Bind.domainProperty(Source.direct(Gacha, "id")),
      type: Bind.static("salesItem"),
    },
  grnFieldMounts: [
    { parameterName: "salesPeriodEventId", mountedResource: schedule.resourceId("schedule.Namespace"), keyMappings: [
      { grnKeyName: "namespaceName", sourceKeyName: "namespaceName" },
    ] },
  ],
  grnKeyBindings: [
    { parameterName: "salesPeriodEventId", keyName: "eventName", directive: Bind.domainProperty(Source.direct(Gacha, "schedule")) },
  ],
  arrayChildren: {
    salesItem: [
      defineMasterDataResource({
  model: GS2.showcase.SalesItem,
  mount: Gacha,
  bindings: {
          metadata: Bind.static(""),
          name: Bind.domainProperty(Source.direct(Gacha, "id")),
        },
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
  model: GS2.transaction.AcquireAction,
  actionProgram: ActionProgram.concrete("Gs2Lottery:DrawByUserId", {
                namespaceName: Bind.resourceKey(),
                lotteryName: Bind.resourceKey(),
                userId: Bind.placeholder("#{userId}"),
                count: Bind.static(1),
                config: Bind.null(),
              }),
  resourceLink: LotteryModel,
}),
      defineMasterDataResource({
  model: GS2.transaction.AcquireAction,
  mount: Gacha,
  actionProgram: ActionProgram.domainProperty(Source.parent(Source.direct(Gacha, "drawAcquireActions"))),
}),
    ],
    consumeActions: [
      defineMasterDataResource({
  model: GS2.transaction.ConsumeAction,
  mount: Gacha,
  actionProgram: ActionProgram.domainProperty(Source.parent(Source.direct(Gacha, "consumeActions"))),
}),
    ],
  },
}),
    ],
  },
});

// One display item per offer row, beside the gacha rows' own: its sales item draws the gacha, then the guaranteed pool, then
// grants the offer's own acquire actions.
const OfferDisplayItem = defineMasterDataResource({
  model: GS2.showcase.DisplayItem,
  mount: GachaOffer,
  bindings: {
    displayItemId: Bind.domainProperty(Source.direct(GachaOffer, "id")),
    type: Bind.static("salesItem"),
  },
  grnFieldMounts: [
    {
      parameterName: "salesPeriodEventId",
      mountedResource: schedule.resourceId("schedule.Namespace"),
      keyMappings: [{ grnKeyName: "namespaceName", sourceKeyName: "namespaceName" }],
    },
  ],
  grnKeyBindings: [
    {
      parameterName: "salesPeriodEventId",
      keyName: "eventName",
      directive: Bind.domainProperty(Source.direct(GachaOffer, "schedule")),
    },
  ],
  arrayChildren: {
    salesItem: [
      defineMasterDataResource({
        model: GS2.showcase.SalesItem,
        mount: GachaOffer,
        bindings: {
          metadata: Bind.static("gachaOffer"),
          name: Bind.domainProperty(Source.direct(GachaOffer, "id")),
        },
        arrayChildren: {
          acquireActions: [
            defineMasterDataResource({
              model: GS2.transaction.AcquireAction,
              mount: GachaOffer,
              actionProgram: ActionProgram.transform(DrawGacha, [
                Arg.domainProperty("gacha", Source.parent(Source.direct(GachaOffer, "gacha"))),
                Arg.domainProperty("count", Source.parent(Source.direct(GachaOffer, "drawCount"))),
              ]),
            }),
            defineMasterDataResource({
              model: GS2.transaction.AcquireAction,
              mount: GachaOffer,
              actionProgram: ActionProgram.transform(DrawGachaPool, [
                Arg.domainProperty(
                  "pool",
                  Source.parent(Source.direct(GachaOffer, "guaranteedPool"))
                ),
                Arg.domainProperty(
                  "count",
                  Source.parent(Source.direct(GachaOffer, "guaranteedCount"))
                ),
              ]),
            }),
            defineMasterDataResource({
              model: GS2.transaction.AcquireAction,
              mount: GachaOffer,
              actionProgram: ActionProgram.domainProperty(
                Source.parent(Source.direct(GachaOffer, "acquireActions"))
              ),
            }),
          ],
          consumeActions: [
            defineMasterDataResource({
              model: GS2.transaction.ConsumeAction,
              mount: GachaOffer,
              actionProgram: ActionProgram.domainProperty(
                Source.parent(Source.direct(GachaOffer, "consumeActions"))
              ),
            }),
          ],
        },
      }),
    ],
  },
});

const Showcase = defineMasterDataResource({
  model: GS2.showcase.Showcase,
  bindings: {
      name: Bind.static("Showcase"),
      salesPeriodEventId: Bind.null(),
    },
  arrayChildren: {
    displayItems: [
      DisplayItem,
      OfferDisplayItem,
    ],
  },
});

export const microShopCharacterGacha = definePackage({
  id: "micro-shop-character-gacha",
  version: "0.0.10",
  usageNotes,
  display: {
    ja: {
      label: "キャラクターガチャ",
      description:
        "通貨を消費してキャラクターを排出するガチャです。排出率をレアリティごとに設定できます。",
    },
    en: {
      label: "Character Gacha",
      description: "A currency-funded gacha that draws characters, with per-rarity drop rates.",
    },
  },
  dependencies: {
    "foundation-economy-character": "github:gs2io/gs2-studio-package",
    "foundation-economy-character-dictionary": "github:gs2io/gs2-studio-package",
    "foundation-economy-schedule": "github:gs2io/gs2-studio-package",
    "foundation-economy-currency": "github:gs2io/gs2-studio-package",
  },
  domainTypes: [
    CharacterRate,
    GachaRarityRate,
    GachaRarity,
    Gacha,
    GachaPool,
    GachaPoolRarityRate,
    GachaOffer,
  ],
  actionTransforms: [DrawGacha, DrawGachaPool],
  delegatedActions: [
    { target: Gacha, methodName: "Buy", action: { targetActionKey: "Gs2Showcase:DisplayItem.Buy", targetResource: DisplayItem, parameterOverrides: [] } },
    // An offer's draw count already says how many draws one purchase gives, so the generated Buy buys one.
    {
      target: GachaOffer,
      methodName: "Buy",
      action: {
        targetActionKey: "Gs2Showcase:DisplayItem.Buy",
        targetResource: OfferDisplayItem,
        parameterOverrides: [{ parameterName: "quantity", source: { kind: "static", value: 1 } }],
      },
    },
  ],
  masterDataResources: [
    defineMasterDataResource({
  model: GS2.lottery.Namespace,
  bindings: {
        name: Bind.static("CharacterGacha"),
        ...Bind.nulls("lotteryTriggerScriptId", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
  children: [
    LotteryModel,
    PrizeTable,
    RarityPrizeTable,
    PoolLotteryModel,
    PoolPrizeTable,
  ],
}),
    defineMasterDataResource({
  model: GS2.showcase.Namespace,
  bindings: {
        name: Bind.static("CharacterGacha"),
        ...Bind.nulls("buyScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
  children: [
    Showcase,
  ],
}),
  ],
});
