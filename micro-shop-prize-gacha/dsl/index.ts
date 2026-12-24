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

import scheduleSurface from "../../foundation-economy-schedule/dsl/dependency-surface.json";

import usageNotes from "./USAGE.md?raw";

const schedule = dependencyPackage(scheduleSurface);

const Schedule = schedule.type("Schedule");

const PrizeGachaRarity = defineDomainType("PrizeGachaRarity", {
  localizedDisplay: {
    ja: {
      label: "レアリティ",
      description: "ガチャのレアリティ区分です。景品は、選ばれたレアリティの中から抽選されます。",
    },
    en: {
      label: "Rarity",
      description: "A gacha rarity tier. A prize is drawn among those of the rarity drawn.",
    },
  },
  localizedProperties: {
    id: jaEnId("ガチャレアリティ", "gacha rarity"),
  },
});

const PrizeGachaPrize = defineDomainType("PrizeGachaPrize", {
  properties: {
    rarity: PT.ref(PrizeGachaRarity).assetDelivery().required(),
    weight: PT.int32().assetDelivery().required(),
    acquireActions: PT.listOf(PT.acquireAction()).masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "景品",
      description: "レアリティの中で排出される景品と、その比率を設定します。景品の中身は入手アクションで書きます。",
    },
    en: {
      label: "Prize",
      description: "A prize of a rarity tier and its draw weight. What the prize gives is its acquire actions.",
    },
  },
  localizedProperties: {
    id: jaEnId("景品", "prize"),
    rarity: jaEnField(
      "レアリティ",
      "Rarity",
      "この景品が属するガチャレアリティです。",
      "Gacha rarity this prize belongs to."
    ),
    weight: jaEnField(
      "抽選重み",
      "Draw weight",
      "同じレアリティ内でこの景品が選ばれる相対的な重みです。",
      "Relative weight used to draw this prize within its rarity."
    ),
    acquireActions: jaEnField(
      "景品の中身",
      "Prize grants",
      "この景品が出たときに実行する入手アクションです。キャラクター・カード・アイテムなどを渡すアクションを上書きで足します。",
      "Acquire actions run when this prize is drawn. Append the actions that give a character, a card, an item and so on in an overlay."
    ),
  },
});

// A draw table. It is never sold by itself: a resource mounted on a type makes an entry for every row of it, so the
// display items live on the offers alone and a table that no offer sells cannot be bought.
const PrizeGacha = defineDomainType("PrizeGacha", {
  localizedDisplay: {
    ja: {
      label: "ガチャの抽選",
      description:
        "レアリティの排出率で景品を抽選する表です。単体では売らず、売り方の行が引く回数と代価を決めます。確定枠（SR 以上だけなど）も別の抽選の行にします。",
    },
    en: {
      label: "Gacha draw",
      description:
        "A table that draws a prize by its rarity rates. It is never sold by itself: offers say how many draws one purchase gives and what it costs. A guaranteed draw, such as SR or above only, is a draw row of its own.",
    },
  },
  localizedProperties: {
    id: jaEnId("ガチャの抽選", "gacha draw"),
  },
});

const PrizeGachaRarityRate = defineDomainType("PrizeGachaRarityRate", {
  properties: {
    gacha: PT.ref(PrizeGacha).assetDelivery().required(),
    rarity: PT.ref(PrizeGachaRarity).assetDelivery().required(),
    weight: PT.int32().assetDelivery().required(),
  },
  compositeKey: ["gacha", "rarity"],
  localizedDisplay: {
    ja: {
      label: "レアリティ排出率",
      description: "ガチャの抽選で各レアリティが選ばれる排出率を設定します。",
    },
    en: {
      label: "Rarity rate",
      description: "Configures the draw rate for each rarity tier in a gacha draw.",
    },
  },
  localizedProperties: {
    id: jaEnId("レアリティ排出率", "rarity draw rate"),
    gacha: jaEnField(
      "ガチャの抽選",
      "Gacha draw",
      "この排出率を適用するガチャの抽選です。",
      "Gacha draw to which this rarity rate applies."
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
const PrizeGachaOffer = defineDomainType("PrizeGachaOffer", {
  properties: {
    gacha: PT.ref(PrizeGacha).assetDelivery().required(),
    drawCount: PT.int32().assetDelivery().required(),
    guaranteedGacha: PT.ref(PrizeGacha).assetDelivery(),
    guaranteedCount: PT.int32().assetDelivery().requiredWhen(Cond.isSet("guaranteedGacha")),
    schedule: PT.ref(Schedule).assetDelivery(),
    consumeActions: PT.listOf(PT.consumeAction()).masterData().required(),
    acquireActions: PT.listOf(PT.acquireAction()).masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "ガチャの売り方",
      description:
        "ガチャの売り方（単発、10 連、1 日 1 回の割引、チケットなど）です。1 回の購入で引く回数・確定枠・代価を設定します。",
    },
    en: {
      label: "Gacha offer",
      description:
        "One way to sell a gacha, such as one draw, ten draws at once, a daily discount or a ticket: the draws one purchase gives, its guaranteed draws and its cost.",
    },
  },
  localizedProperties: {
    id: jaEnId("ガチャの売り方", "gacha offer"),
    gacha: jaEnField(
      "ガチャの抽選",
      "Gacha draw",
      "引くガチャの抽選です。",
      "Gacha draw to draw."
    ),
    drawCount: jaEnField(
      "抽選回数",
      "Draw count",
      "1 回の購入でガチャの抽選を引く回数です。1 以上にします。",
      "Number of draws one purchase gives. Set 1 or more."
    ),
    guaranteedGacha: jaEnField(
      "確定枠の抽選",
      "Guaranteed draw",
      "確定枠で引くガチャの抽選です（SR 以上だけの抽選など）。空なら確定枠はありません。",
      "Gacha draw of the guaranteed draws, such as one of SR or above. While it is empty, the offer has no guaranteed draw."
    ),
    guaranteedCount: jaEnField(
      "確定枠の回数",
      "Guaranteed draw count",
      "1 回の購入で確定枠の抽選を引く回数です。確定枠の抽選を選んだら 1 以上にします。",
      "Number of guaranteed draws one purchase gives. Set 1 or more when a guaranteed draw is chosen."
    ),
    schedule: jaEnField(
      "販売期間",
      "Sales period",
      "この売り方で売る期間のスケジュールです。空ならいつでも買えます。",
      "Schedule during which this offer is sold. While it is empty, the offer can be bought at any time."
    ),
    consumeActions: jaEnField(
      "購入のコスト",
      "Purchase costs",
      "1 回の購入で実行する消費アクションです。通貨・チケットの消費や購入回数の上限に使います。空なら無料で引けます。",
      "Consume actions executed for one purchase, such as spending currency or a ticket, or a purchase limit. While it is empty, the offer is free."
    ),
    acquireActions: jaEnField(
      "購入ごとの追加付与",
      "Acquire actions per purchase",
      "1 回の購入で、抽選と同じトランザクションで実行する獲得アクションです。天井のポイントやミッションのカウンターに使います。",
      "Acquire actions executed in the same transaction as the draws of one purchase, such as pity points or a mission counter."
    ),
  },
});

const LotteryModel = defineMasterDataResource({
  model: GS2.lottery.LotteryModel,
  mount: PrizeGacha,
  bindings: {
    name: Bind.domainProperty(Source.direct(PrizeGacha, "id")),
    prizeTableName: Bind.domainProperty(Source.direct(PrizeGacha, "id")),
    method: Bind.static("prize_table"),
    mode: Bind.static("normal"),
  },
});

// A draw's table picks a rarity, whose own table then picks a prize.
const PrizeTable = defineMasterDataResource({
  model: GS2.lottery.PrizeTable,
  mount: PrizeGacha,
  bindings: {
    name: Bind.domainProperty(Source.direct(PrizeGacha, "id")),
  },
  arrayChildren: {
    prizes: [
      defineMasterDataResource({
        model: GS2.lottery.Prize,
        mount: PrizeGachaRarityRate,
        bindings: {
          type: Bind.static("prize_table"),
          prizeId: Bind.domainProperty(Source.direct(PrizeGachaRarityRate, "id")),
          prizeTableName: Bind.domainProperty(Source.direct(PrizeGachaRarityRate, "rarity")),
          weight: Bind.domainProperty(Source.direct(PrizeGachaRarityRate, "weight")),
        },
      }),
    ],
  },
});

const RarityPrizeTable = defineMasterDataResource({
  model: GS2.lottery.PrizeTable,
  mount: PrizeGachaRarity,
  bindings: {
    name: Bind.domainProperty(Source.direct(PrizeGachaRarity, "id")),
  },
  arrayChildren: {
    prizes: [
      defineMasterDataResource({
        model: GS2.lottery.Prize,
        mount: PrizeGachaPrize,
        bindings: {
          type: Bind.static("action"),
          prizeId: Bind.domainProperty(Source.direct(PrizeGachaPrize, "id")),
          weight: Bind.domainProperty(Source.direct(PrizeGachaPrize, "weight")),
        },
        arrayChildren: {
          acquireActions: [
            defineMasterDataResource({
              model: GS2.transaction.AcquireAction,
              mount: PrizeGachaPrize,
              actionProgram: ActionProgram.domainProperty(
                Source.parent(Source.direct(PrizeGachaPrize, "acquireActions"))
              ),
            }),
          ],
        },
      }),
    ],
  },
});

// Draws `count` prizes of a draw table in one action.
const DrawPrizeGacha = defineActionTransform("DrawPrizeGacha", {
  category: "acquire",
  parameters: {
    gacha: { type: PT.ref(PrizeGacha) },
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

// The guaranteed draws of an offer, and nothing for an offer that names no guaranteed draw or gives it no draw: GS2
// refuses a draw of 0.
const DrawGuaranteedPrizeGacha = defineActionTransform("DrawGuaranteedPrizeGacha", {
  category: "acquire",
  parameters: {
    gacha: { type: PT.ref(PrizeGacha), required: false },
    count: { type: PT.int32(), required: false },
  },
  outputs: [
    {
      kind: "delegation",
      target: () => DrawPrizeGacha,
      conditions: [
        { sourceParameter: "gacha", operator: "neq", value: "" },
        { sourceParameter: "count", operator: "gt", value: 0 },
      ],
      arguments: {
        gacha: { kind: "parameter", sourceParameter: "gacha" },
        count: { kind: "parameter", sourceParameter: "count" },
      },
    },
  ],
});

// One display item per offer row: its sales item draws the gacha, then the guaranteed draw, then grants the offer's
// own acquire actions, for the offer's own cost.
const OfferDisplayItem = defineMasterDataResource({
  model: GS2.showcase.DisplayItem,
  mount: PrizeGachaOffer,
  bindings: {
    displayItemId: Bind.domainProperty(Source.direct(PrizeGachaOffer, "id")),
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
      directive: Bind.domainProperty(Source.direct(PrizeGachaOffer, "schedule")),
    },
  ],
  arrayChildren: {
    salesItem: [
      defineMasterDataResource({
        model: GS2.showcase.SalesItem,
        mount: PrizeGachaOffer,
        bindings: {
          metadata: Bind.static(""),
          name: Bind.domainProperty(Source.direct(PrizeGachaOffer, "id")),
        },
        arrayChildren: {
          acquireActions: [
            defineMasterDataResource({
              model: GS2.transaction.AcquireAction,
              mount: PrizeGachaOffer,
              actionProgram: ActionProgram.transform(DrawPrizeGacha, [
                Arg.domainProperty("gacha", Source.parent(Source.direct(PrizeGachaOffer, "gacha"))),
                Arg.domainProperty(
                  "count",
                  Source.parent(Source.direct(PrizeGachaOffer, "drawCount"))
                ),
              ]),
            }),
            defineMasterDataResource({
              model: GS2.transaction.AcquireAction,
              mount: PrizeGachaOffer,
              actionProgram: ActionProgram.transform(DrawGuaranteedPrizeGacha, [
                Arg.domainProperty(
                  "gacha",
                  Source.parent(Source.direct(PrizeGachaOffer, "guaranteedGacha"))
                ),
                Arg.domainProperty(
                  "count",
                  Source.parent(Source.direct(PrizeGachaOffer, "guaranteedCount"))
                ),
              ]),
            }),
            defineMasterDataResource({
              model: GS2.transaction.AcquireAction,
              mount: PrizeGachaOffer,
              actionProgram: ActionProgram.domainProperty(
                Source.parent(Source.direct(PrizeGachaOffer, "acquireActions"))
              ),
            }),
          ],
          consumeActions: [
            defineMasterDataResource({
              model: GS2.transaction.ConsumeAction,
              mount: PrizeGachaOffer,
              actionProgram: ActionProgram.domainProperty(
                Source.parent(Source.direct(PrizeGachaOffer, "consumeActions"))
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
    displayItems: [OfferDisplayItem],
  },
});

export const microShopPrizeGacha = definePackage({
  id: "micro-shop-prize-gacha",
  version: "0.0.2",
  usageNotes,
  display: {
    ja: {
      label: "ガチャ（景品を選べる）",
      description:
        "通貨やチケットを払って景品を抽選するガチャです。景品の中身（キャラクター・カード・アイテムなど）を入手アクションで自由に決められます。",
    },
    en: {
      label: "Prize Gacha",
      description:
        "A gacha that draws prizes for currency or tickets, each prize granting whatever acquire actions you give it: a character, a card, an item.",
    },
  },
  dependencies: {
    "foundation-economy-schedule": "github:gs2io/gs2-studio-package",
  },
  domainTypes: [PrizeGachaPrize, PrizeGachaRarityRate, PrizeGachaRarity, PrizeGacha, PrizeGachaOffer],
  actionTransforms: [DrawPrizeGacha, DrawGuaranteedPrizeGacha],
  delegatedActions: [
    // An offer's draw count already says how many draws one purchase gives, so the generated Buy buys one.
    {
      target: PrizeGachaOffer,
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
        name: Bind.static("PrizeGacha"),
        ...Bind.nulls("lotteryTriggerScriptId", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [LotteryModel, PrizeTable, RarityPrizeTable],
    }),
    defineMasterDataResource({
      model: GS2.showcase.Namespace,
      bindings: {
        name: Bind.static("PrizeGacha"),
        ...Bind.nulls("buyScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [Showcase],
    }),
  ],
});
