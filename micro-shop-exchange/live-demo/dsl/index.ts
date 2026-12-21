import {
  ActionProgram,
  Bind,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  defineOverlayDomainType,
  definePackage,
  defineUiComponent,
  dependencyPackage,
  instance,
  OutputMap,
  PT,
  Source,
  transactionSettingV2,
  UiCond,
  UiItem,
  UiSource,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../../dsl/jaEnField";
import { liveDemoDependencies } from "../../../dsl/liveDemoDependencies";

import exchangeSurface from "../../dsl/dependency-surface.json";

import energySurface from "../../../foundation-economy-energy/dsl/dependency-surface.json";

import inventorySurface from "../../../foundation-economy-inventory/dsl/dependency-surface.json";

const exchange = dependencyPackage(exchangeSurface);

const inventory = dependencyPackage(inventorySurface);

const energy = dependencyPackage(energySurface);

const INVENTORY_DEMO_PACKAGE_ID = "foundation-economy-inventory-demo";

const ENERGY_DEMO_PACKAGE_ID = "foundation-economy-energy-demo";

const Item = inventory.type("Item");

// The items and the stamina are rows of the inventory and stamina demos; their stacks are shared with those demos, so this
// demo adds no row of its own to them.
const POTION = "potion";

const ETHER = "ether";

const ELIXIR = "elixir";

const STAMINA = "stamina";

const TRADE = "trade";

const DRINK = "drink";

const GIFT = "gift";

const STARTER_GIFT = "startergift";

const GIFTS_PER_VISITOR = 1;

// GS2-Exchange lists rates by name, so the ids put the starter gifts first, then the trade, then the drink.
const GIFTS = [
  { id: "gift_potion", rewardItem: POTION, rewardCount: 6 },
  { id: "gift_ether", rewardItem: ETHER, rewardCount: 2 },
  { id: "gift_elixir", rewardItem: ELIXIR, rewardCount: 1 },
] as const;

const TRADES = [{ id: "trade_ether", costItem: POTION, costCount: 3, rewardItem: ETHER, rewardCount: 1 }] as const;

const DRINKS = [{ id: "use_ether", costItem: ETHER, costCount: 1, staminaRecovery: 20 }] as const;

const param = (sourceParameter: string) => ({ kind: "parameter" as const, sourceParameter });

const ref = (packageId: string, transformId: string) => ({ transformPackageId: packageId, transformId });

// The starter gift's counter lives in this demo's own GS2-Limit namespace: a reset schedule that never resets would be a
// new row of foundation-economy-limit, whose stack the usage-limit demo owns.
const StarterGift = defineDomainType("StarterGift", {
  singleEntry: true,
  localizedDisplay: {
    ja: {
      label: "はじめの贈り物",
      description: "3 つの候補から 1 つだけ受け取れる贈り物の、回数制限と選び直しです。",
    },
    en: {
      label: "Starter gift",
      description: "The limit that lets a player take one of the three starter gifts, and the press that clears it.",
    },
  },
  localizedProperties: {
    id: jaEnId("はじめの贈り物", "starter gift"),
  },
});

const StarterGiftLimitModel = defineMasterDataResource({
  model: GS2.limit.LimitModel,
  mount: StarterGift,
  bindings: {
    name: Bind.domainProperty(Source.direct(StarterGift, "id")),
    metadata: Bind.static(""),
    resetType: Bind.static("notReset"),
    ...Bind.nulls("resetDayOfWeek", "resetDayOfMonth", "resetHour", "days", "anchorTimestamp"),
  },
});

const TakeStarterGift = defineActionTransform("TakeStarterGift", {
  category: "consume",
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Limit:CountUpByUserId",
      resource: () => StarterGiftLimitModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        limitName: OutputMap.static(STARTER_GIFT),
        counterName: OutputMap.static(STARTER_GIFT),
        userId: OutputMap.placeholder("#{userId}"),
        countUpValue: OutputMap.static(1),
        maxValue: OutputMap.static(GIFTS_PER_VISITOR),
      },
    },
  ],
});

const ClearStarterGift = defineActionTransform("ClearStarterGift", {
  category: "acquire",
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Limit:DeleteCounterByUserId",
      resource: () => StarterGiftLimitModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        limitName: OutputMap.static(STARTER_GIFT),
        counterName: OutputMap.static(STARTER_GIFT),
        userId: OutputMap.placeholder("#{userId}"),
      },
    },
  ],
});

// One overlay attaches one transform to each action list, so each list bundles the outputs every kind of exchange needs and
// a row gets only the outputs whose conditions its properties meet.
const ExchangeCost = defineActionTransform("ExchangeCost", {
  category: "consume",
  parameters: {
    kind: { type: PT.enum(TRADE, DRINK, GIFT) },
    costItem: { type: PT.ref(Item), required: false },
    costCount: { type: PT.int32(), required: false },
  },
  outputs: [
    {
      kind: "delegation",
      target: ref(inventory.packageId, inventory.transformId("ConsumeItem")),
      conditions: [{ sourceParameter: "costCount", operator: "gt", value: 0 }],
      arguments: { itemName: param("costItem"), count: param("costCount") },
    },
    {
      kind: "delegation",
      target: () => TakeStarterGift,
      conditions: [{ sourceParameter: "kind", operator: "eq", value: GIFT }],
      arguments: {},
    },
  ],
});

const ExchangeReward = defineActionTransform("ExchangeReward", {
  category: "acquire",
  parameters: {
    rewardItem: { type: PT.ref(Item), required: false },
    rewardCount: { type: PT.int32(), required: false },
    staminaRecovery: { type: PT.int32(), required: false },
  },
  outputs: [
    {
      kind: "delegation",
      target: ref(inventory.packageId, inventory.transformId("AcquireItem")),
      conditions: [{ sourceParameter: "rewardCount", operator: "gt", value: 0 }],
      arguments: { itemName: param("rewardItem"), count: param("rewardCount") },
    },
    {
      kind: "delegation",
      target: ref(energy.packageId, energy.transformId("RecoveryEnergy")),
      conditions: [{ sourceParameter: "staminaRecovery", operator: "gt", value: 0 }],
      arguments: { energy: { kind: "static", value: STAMINA }, value: param("staminaRecovery") },
    },
  ],
});

const ExchangeRate = defineOverlayDomainType("ExchangeRate", exchange.overlay("ExchangeRate"), {
  properties: {
    kind: PT.enum(TRADE, DRINK, GIFT).assetDelivery().required(),
    costItem: PT.ref(Item).assetDelivery(),
    costCount: PT.int32().assetDelivery(),
    rewardItem: PT.ref(Item).assetDelivery(),
    rewardCount: PT.int32().assetDelivery(),
    staminaRecovery: PT.int32().assetDelivery(),
  },
  actionPropertyTransforms: prop => [
    {
      targetProperty: "consumeActions",
      mode: "append",
      transform: ExchangeCost,
      arguments: [
        { parameterName: "kind", source: prop("kind") },
        { parameterName: "costItem", source: prop("costItem") },
        { parameterName: "costCount", source: prop("costCount") },
      ],
    },
    {
      targetProperty: "acquireActions",
      mode: "append",
      transform: ExchangeReward,
      arguments: [
        { parameterName: "rewardItem", source: prop("rewardItem") },
        { parameterName: "rewardCount", source: prop("rewardCount") },
        { parameterName: "staminaRecovery", source: prop("staminaRecovery") },
      ],
    },
  ],
  localizedDisplay: {
    ja: {
      label: "交換",
      description:
        "ライブデモの交換です。アイテムどうしの交換、アイテムを使ったスタミナの回復、3 つから 1 つだけ選ぶはじめの贈り物があります。",
    },
    en: {
      label: "Exchange",
      description:
        "An exchange of the live demo: an item trade, an item used up to recover stamina, or one of the three starter gifts.",
    },
  },
  localizedProperties: {
    kind: jaEnField(
      "交換の種類",
      "Kind",
      "trade はアイテムどうしの交換、drink はアイテムを使ったスタミナの回復、gift ははじめの贈り物です。",
      "trade is an item trade, drink uses up an item to recover stamina, and gift is a starter gift."
    ),
    costItem: jaEnField(
      "差し出すアイテム",
      "Cost item",
      "交換で差し出すアイテムです。",
      "Item the exchange takes."
    ),
    costCount: jaEnField(
      "差し出す数",
      "Cost count",
      "交換で差し出すアイテムの数です。",
      "How many of the cost item the exchange takes.",
      { ja: "個", en: "items" }
    ),
    rewardItem: jaEnField(
      "受け取るアイテム",
      "Reward item",
      "交換で受け取るアイテムです。",
      "Item the exchange grants."
    ),
    rewardCount: jaEnField(
      "受け取る数",
      "Reward count",
      "交換で受け取るアイテムの数です。",
      "How many of the reward item the exchange grants.",
      { ja: "個", en: "items" }
    ),
    staminaRecovery: jaEnField(
      "回復するスタミナ",
      "Stamina recovery",
      "交換で回復するスタミナの量です。",
      "Stamina the exchange recovers."
    ),
  },
});

const StartOverRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: StarterGift,
  bindings: { name: Bind.domainProperty(Source.direct(StarterGift, "id")) },
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: StarterGift,
        actionProgram: ActionProgram.transform(() => ClearStarterGift, []),
      }),
    ],
  },
});

export const microShopExchangeDemo = definePackage({
  id: "micro-shop-exchange-demo",
  version: "0.0.1",
  display: {
    ja: {
      label: "交換所（デモデータ）",
      description:
        "ライブデモ用に、アイテムどうしの交換、アイテムを使ったスタミナの回復、3 つから 1 つだけ選ぶはじめの贈り物と、贈り物を選び直す操作を提供します。アイテムとスタミナは在庫とスタミナのデモから借ります。",
    },
    en: {
      label: "Exchange (demo data)",
      description:
        "Supplies the live demo's item trade, the item used up to recover stamina, the three starter gifts of which a player takes one, and the press that lets the player choose again. The items and the stamina come from the inventory and stamina demos.",
    },
  },
  dependencies: liveDemoDependencies(
    exchange.packageId,
    inventory.packageId,
    INVENTORY_DEMO_PACKAGE_ID,
    energy.packageId,
    ENERGY_DEMO_PACKAGE_ID
  ),
  domainTypes: [ExchangeRate, StarterGift],
  actionTransforms: [ExchangeCost, ExchangeReward, TakeStarterGift, ClearStarterGift],
  instances: [
    ...GIFTS.map(({ id, rewardItem, rewardCount }) =>
      instance(ExchangeRate, id, { kind: GIFT, rewardItem, rewardCount })
    ),
    ...TRADES.map(({ id, costItem, costCount, rewardItem, rewardCount }) =>
      instance(ExchangeRate, id, { kind: TRADE, costItem, costCount, rewardItem, rewardCount })
    ),
    ...DRINKS.map(({ id, costItem, costCount, staminaRecovery }) =>
      instance(ExchangeRate, id, { kind: DRINK, costItem, costCount, staminaRecovery })
    ),
    instance(StarterGift, STARTER_GIFT, {}),
  ],
  delegatedActions: [
    {
      target: StarterGift,
      methodName: "StartOver",
      action: {
        targetActionKey: "Gs2Exchange:RateModel.Exchange",
        targetResource: StartOverRateModel,
        parameterOverrides: [{ parameterName: "count", source: { kind: "static", value: 1 } }],
      },
    },
  ],
  masterDataResources: [
    defineMasterDataResource({
      model: GS2.limit.Namespace,
      bindings: {
        name: Bind.static("ExchangeStarterGift"),
        ...Bind.nulls("countUpScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [StarterGiftLimitModel],
    }),
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static("ExchangeStartOver"),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        // Auto-run executes the transaction without a second client request after the exchange.
        transactionSettingV2: transactionSettingV2(),
      },
      children: [StartOverRateModel],
    }),
  ],
  uiComponents: [
    defineUiComponent(ExchangeRate, {
      items: [
        UiItem.templateLabel(
          "TradeLabel",
          "Give {costItem} x{costCount}, get {rewardItem} x{rewardCount}",
          {
            costItem: UiSource.prop("costItem"),
            costCount: UiSource.prop("costCount"),
            rewardItem: UiSource.prop("rewardItem"),
            rewardCount: UiSource.prop("rewardCount"),
          },
          { name: "ExchangeRate" }
        ),
        UiItem.templateLabel(
          "DrinkLabel",
          "Use {costItem} x{costCount}, recover {staminaRecovery} stamina",
          {
            costItem: UiSource.prop("costItem"),
            costCount: UiSource.prop("costCount"),
            staminaRecovery: UiSource.prop("staminaRecovery"),
          },
          { name: "ExchangeRate" }
        ),
        UiItem.templateLabel(
          "GiftLabel",
          `Starter gift: {rewardItem} x{rewardCount} (pick 1 of ${GIFTS.length})`,
          { rewardItem: UiSource.prop("rewardItem"), rewardCount: UiSource.prop("rewardCount") },
          { name: "ExchangeRate" }
        ),
        UiItem.activeToggle("NotTradeActiveToggle", UiCond.neq(UiSource.prop("kind"), UiSource.lit(TRADE)), {
          name: "ExchangeRate",
        }),
        UiItem.activeToggle("NotDrinkActiveToggle", UiCond.neq(UiSource.prop("kind"), UiSource.lit(DRINK)), {
          name: "ExchangeRate",
        }),
        UiItem.activeToggle("NotGiftActiveToggle", UiCond.neq(UiSource.prop("kind"), UiSource.lit(GIFT)), {
          name: "ExchangeRate",
        }),
      ],
    }),
    defineUiComponent(StarterGift, {
      items: [
        UiItem.templateLabel(
          "RuleLabel",
          `Take one of the ${GIFTS.length} starter gifts below. They count up one counter that stops at ${GIFTS_PER_VISITOR}, so GS2 refuses the others. Start over clears the counter.`,
          {},
          { name: "StarterGift" }
        ),
        UiItem.buttonAction("StartOverButton", "StartOver", undefined, { name: "StarterGift" }),
      ],
    }),
  ],
});
