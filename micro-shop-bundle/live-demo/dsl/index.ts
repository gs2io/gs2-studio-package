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
  UiItem,
  UiSource,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../../dsl/jaEnField";
import { liveDemoDependencies } from "../../../dsl/liveDemoDependencies";

import bundleSurface from "../../dsl/dependency-surface.json";

import currencySurface from "../../../foundation-economy-currency/dsl/dependency-surface.json";

import inventorySurface from "../../../foundation-economy-inventory/dsl/dependency-surface.json";

import scheduleSurface from "../../../foundation-economy-schedule/dsl/dependency-surface.json";

const bundle = dependencyPackage(bundleSurface);

const currency = dependencyPackage(currencySurface);

const inventory = dependencyPackage(inventorySurface);

const schedule = dependencyPackage(scheduleSurface);

const CURRENCY_DEMO_PACKAGE_ID = "foundation-economy-currency-demo";

const CURRENCY_SHOP_PACKAGE_ID = "micro-shop-currency";

const SCHEDULE_DEMO_PACKAGE_ID = "foundation-economy-schedule-demo";

const INVENTORY_DEMO_PACKAGE_ID = "foundation-economy-inventory-demo";

// The items, the wallet slot and the happy hour are rows of the inventory, currency and schedule demos, whose stacks
// this demo shares. The bundles' store products were added to the currency demo for this demo: GS2-Money2 keeps store
// products in the shared currency stack, so every demo that deploys that stack carries them.
const POTION = "potion";

const ETHER = "ether";

const ELIXIR = "elixir";

const WALLET_SLOT = 0;

const HAPPY_HOUR = "happy-hour";

// The schedule demo's TriggerPull row opens the happy hour for this long (its PullRateModel's ttlSeconds).
const HAPPY_HOUR_MINUTES = 5;

// A single-entry row's id is its type name in lower case; the GS2-Limit model takes the row's id as its name.
const PURCHASE_LIMIT = "purchaselimit";

interface Bundle {
  readonly id: string;
  readonly potions?: number;
  readonly ethers?: number;
  readonly elixirs?: number;
  readonly coins?: number;
  readonly maxPurchases?: number;
  readonly schedule?: string;
}

// Each bundle's store product is the currency demo's StoreProduct row of the same id.
const BUNDLES: readonly Bundle[] = [
  { id: "starter_pack", potions: 5, ethers: 2, coins: 100, maxPurchases: 1 },
  { id: "happy_hour_pack", elixirs: 1, coins: 300, schedule: HAPPY_HOUR },
  { id: "potion_pack", potions: 3 },
];

const LIMITED_BUNDLES = BUNDLES.filter(({ maxPurchases }) => maxPurchases !== undefined);

function contentsOf({ potions, ethers, elixirs, coins }: Bundle): string {
  return [
    potions === undefined ? undefined : `${POTION} x${potions}`,
    ethers === undefined ? undefined : `${ETHER} x${ethers}`,
    elixirs === undefined ? undefined : `${ELIXIR} x${elixirs}`,
    coins === undefined ? undefined : `${coins} coins`,
  ]
    .filter(part => part !== undefined)
    .join(", ");
}

function termsOf({ maxPurchases, schedule }: Bundle): string {
  const period =
    schedule === HAPPY_HOUR
      ? `On sale only during your happy hour (${HAPPY_HOUR_MINUTES} minutes from Pull below)`
      : "On sale any time";
  const limit =
    maxPurchases === undefined ? "as often as you like" : `${maxPurchases} per player`;
  return `${period}, ${limit}.`;
}

const param = (sourceParameter: string) => ({ kind: "parameter" as const, sourceParameter });

const ref = (packageId: string, transformId: string) => ({ transformPackageId: packageId, transformId });

// The purchase limit counts in this demo's own GS2-Limit namespace: a reset schedule that never resets, and a counter per
// bundle, would be new rows of foundation-economy-limit, whose stack the usage-limit demo owns.
const PurchaseLimit = defineDomainType("PurchaseLimit", {
  singleEntry: true,
  localizedDisplay: {
    ja: {
      label: "購入回数の上限",
      description: "パックの購入回数を数える回数制限と、その数をやり直す操作です。",
    },
    en: {
      label: "Purchase limit",
      description: "The limit that counts the purchases of a bundle, and the press that clears the counts.",
    },
  },
  localizedProperties: {
    id: jaEnId("購入回数の上限", "purchase limit"),
  },
});

const PurchaseLimitModel = defineMasterDataResource({
  model: GS2.limit.LimitModel,
  mount: PurchaseLimit,
  bindings: {
    name: Bind.domainProperty(Source.direct(PurchaseLimit, "id")),
    metadata: Bind.static(""),
    resetType: Bind.static("notReset"),
    ...Bind.nulls("resetDayOfWeek", "resetDayOfMonth", "resetHour", "days", "anchorTimestamp"),
  },
});

// A bundle with no maximum gets no output, so it can be bought as often as the player likes.
const CountUpPurchase = defineActionTransform("CountUpPurchase", {
  category: "consume",
  parameters: {
    bundle: { type: PT.string() },
    maxPurchases: { type: PT.int32(), required: false },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Limit:CountUpByUserId",
      resource: () => PurchaseLimitModel,
      conditions: [{ sourceParameter: "maxPurchases", operator: "gt", value: 0 }],
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        limitName: OutputMap.static(PURCHASE_LIMIT),
        counterName: OutputMap.parameter("bundle"),
        userId: OutputMap.placeholder("#{userId}"),
        countUpValue: OutputMap.static(1),
        maxValue: OutputMap.parameter("maxPurchases"),
      },
    },
  ],
});

// Clears the counter of every bundle with a limit, so the visitor can buy them again.
const ClearPurchases = defineActionTransform("ClearPurchases", {
  category: "acquire",
  outputs: LIMITED_BUNDLES.map(({ id }) => ({
    kind: "direct" as const,
    actionName: "Gs2Limit:DeleteCounterByUserId",
    resource: () => PurchaseLimitModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      limitName: OutputMap.static(PURCHASE_LIMIT),
      counterName: OutputMap.static(id),
      userId: OutputMap.placeholder("#{userId}"),
    },
  })),
});

// One overlay attaches one transform to each action list, so the contents bundle every kind a bundle can hold, and a row
// gets only the outputs for the kinds it sets.
const BundleContents = defineActionTransform("BundleContents", {
  category: "acquire",
  parameters: {
    potions: { type: PT.int32(), required: false },
    ethers: { type: PT.int32(), required: false },
    elixirs: { type: PT.int32(), required: false },
    coins: { type: PT.int32(), required: false },
  },
  outputs: [
    {
      kind: "delegation",
      target: ref(inventory.packageId, inventory.transformId("AcquireItem")),
      conditions: [{ sourceParameter: "potions", operator: "gt", value: 0 }],
      arguments: { itemName: { kind: "static", value: POTION }, count: param("potions") },
    },
    {
      kind: "delegation",
      target: ref(inventory.packageId, inventory.transformId("AcquireItem")),
      conditions: [{ sourceParameter: "ethers", operator: "gt", value: 0 }],
      arguments: { itemName: { kind: "static", value: ETHER }, count: param("ethers") },
    },
    {
      kind: "delegation",
      target: ref(inventory.packageId, inventory.transformId("AcquireItem")),
      conditions: [{ sourceParameter: "elixirs", operator: "gt", value: 0 }],
      arguments: { itemName: { kind: "static", value: ELIXIR }, count: param("elixirs") },
    },
    {
      kind: "delegation",
      target: ref(currency.packageId, currency.transformId("DepositFreeCurrency")),
      conditions: [{ sourceParameter: "coins", operator: "gt", value: 0 }],
      arguments: { slot: { kind: "static", value: WALLET_SLOT }, count: param("coins") },
    },
  ],
});

const BundleProduct = defineOverlayDomainType("BundleProduct", bundle.overlay("BundleProduct"), {
  properties: {
    contents: PT.string().assetDelivery().required(),
    terms: PT.string().assetDelivery().required(),
    potions: PT.int32().assetDelivery(),
    ethers: PT.int32().assetDelivery(),
    elixirs: PT.int32().assetDelivery(),
    coins: PT.int32().assetDelivery(),
    maxPurchases: PT.int32().assetDelivery(),
  },
  actionPropertyTransforms: prop => [
    {
      targetProperty: "consumeActions",
      mode: "append",
      transform: CountUpPurchase,
      arguments: [
        { parameterName: "bundle", source: prop("id") },
        { parameterName: "maxPurchases", source: prop("maxPurchases") },
      ],
    },
    {
      targetProperty: "acquireActions",
      mode: "append",
      transform: BundleContents,
      arguments: [
        { parameterName: "potions", source: prop("potions") },
        { parameterName: "ethers", source: prop("ethers") },
        { parameterName: "elixirs", source: prop("elixirs") },
        { parameterName: "coins", source: prop("coins") },
      ],
    },
  ],
  localizedDisplay: {
    ja: {
      label: "パック",
      description:
        "ライブデモのパックです。1 人 1 回のスタートダッシュパック、ハッピーアワーの間だけ買えるパック、何度でも買えるポーションのパックがあります。",
    },
    en: {
      label: "Bundle",
      description:
        "A bundle of the live demo: a starter pack each player buys once, a pack on sale only during the player's happy hour, and a potion pack bought as often as the player likes.",
    },
  },
  localizedProperties: {
    contents: jaEnField(
      "中身の説明",
      "Contents",
      "画面に出すパックの中身です。下の数と同じものを書きます。",
      "The bundle's contents as the page shows them, the same as the counts below."
    ),
    terms: jaEnField(
      "販売条件の説明",
      "Terms",
      "画面に出す販売期間と購入回数の上限です。",
      "The sales period and the purchase limit as the page shows them."
    ),
    potions: jaEnField(
      "ポーション",
      "Potions",
      "パックに入るポーションの数です。",
      "How many potions the bundle grants.",
      { ja: "個", en: "items" }
    ),
    ethers: jaEnField(
      "エーテル",
      "Ethers",
      "パックに入るエーテルの数です。",
      "How many ethers the bundle grants.",
      { ja: "個", en: "items" }
    ),
    elixirs: jaEnField(
      "エリクサー",
      "Elixirs",
      "パックに入るエリクサーの数です。",
      "How many elixirs the bundle grants.",
      { ja: "個", en: "items" }
    ),
    coins: jaEnField(
      "コイン",
      "Coins",
      "パックに入る無償のコインの数です。",
      "How many free coins the bundle grants.",
      { ja: "枚", en: "coins" }
    ),
    maxPurchases: jaEnField(
      "購入回数の上限",
      "Purchase limit",
      "1 人が買える回数です。空なら何度でも買えます。",
      "How many times a player can buy the bundle. While it is empty, the bundle can be bought any number of times."
    ),
  },
});

const StartOverRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: PurchaseLimit,
  bindings: { name: Bind.domainProperty(Source.direct(PurchaseLimit, "id")) },
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: PurchaseLimit,
        actionProgram: ActionProgram.transform(() => ClearPurchases, []),
      }),
    ],
  },
});

function bundleRow(bundleSpec: Bundle) {
  const { id, potions, ethers, elixirs, coins, maxPurchases, schedule: period } = bundleSpec;
  return instance(BundleProduct, id, {
    storeProduct: id,
    ...(period === undefined ? {} : { schedule: period }),
    contents: contentsOf(bundleSpec),
    terms: termsOf(bundleSpec),
    ...(potions === undefined ? {} : { potions }),
    ...(ethers === undefined ? {} : { ethers }),
    ...(elixirs === undefined ? {} : { elixirs }),
    ...(coins === undefined ? {} : { coins }),
    ...(maxPurchases === undefined ? {} : { maxPurchases }),
  });
}

export const microShopBundleDemo = definePackage({
  id: "micro-shop-bundle-demo",
  version: "0.0.1",
  display: {
    ja: {
      label: "パックの売り場（デモデータ）",
      description:
        "ライブデモ用に、1 人 1 回のスタートダッシュパック、ハッピーアワーの間だけ買えるパック、何度でも買えるポーションのパックと、購入回数をやり直す操作を提供します。アイテム・コイン・ストア商品・ハッピーアワーは在庫・通貨・スケジュールのデモから借ります。",
    },
    en: {
      label: "Bundle Shop (demo data)",
      description:
        "Supplies the live demo's starter pack each player buys once, a pack on sale only during the player's happy hour, a potion pack bought as often as the player likes, and the press that clears the purchase counts. The items, the coins, the store products and the happy hour come from the inventory, currency and schedule demos.",
    },
  },
  dependencies: liveDemoDependencies(
    bundle.packageId,
    currency.packageId,
    CURRENCY_DEMO_PACKAGE_ID,
    CURRENCY_SHOP_PACKAGE_ID,
    schedule.packageId,
    SCHEDULE_DEMO_PACKAGE_ID,
    inventory.packageId,
    INVENTORY_DEMO_PACKAGE_ID
  ),
  domainTypes: [BundleProduct, PurchaseLimit],
  actionTransforms: [CountUpPurchase, ClearPurchases, BundleContents],
  instances: [...BUNDLES.map(bundleRow), instance(PurchaseLimit, PURCHASE_LIMIT, {})],
  delegatedActions: [
    {
      target: PurchaseLimit,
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
        name: Bind.static("BundlePurchaseLimit"),
        ...Bind.nulls("countUpScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [PurchaseLimitModel],
    }),
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static("BundleStartOver"),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        // Auto-run executes the transaction without a second client request after the exchange.
        transactionSettingV2: transactionSettingV2(),
      },
      children: [StartOverRateModel],
    }),
  ],
  uiComponents: [
    defineUiComponent(BundleProduct, {
      items: [
        UiItem.templateLabel("ContentsLabel", "{contents}", { contents: UiSource.prop("contents") }, { name: "BundleProduct" }),
        UiItem.templateLabel("TermsLabel", "{terms}", { terms: UiSource.prop("terms") }, { name: "BundleProduct" }),
      ],
    }),
    defineUiComponent(PurchaseLimit, {
      items: [
        UiItem.templateLabel(
          "RuleLabel",
          "Buy sends a test receipt, so no money moves. In one transaction GS2-Money2 verifies the receipt, GS2-Showcase checks the sales period, GS2-Limit counts the purchase and the contents are granted; if any step refuses, nothing is granted. Start over deletes the purchase counts.",
          {},
          { name: "PurchaseLimit" }
        ),
        UiItem.buttonAction("StartOverButton", "StartOver", undefined, { name: "PurchaseLimit" }),
      ],
    }),
  ],
});
