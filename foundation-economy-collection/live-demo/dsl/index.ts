import {
  ActionProgram,
  Arg,
  Bind,
  defineActionTransform,
  defineMasterDataResource,
  defineOverlayDomainType,
  definePackage,
  defineUiComponent,
  defineUserDataResource,
  dependencyPackage,
  instance,
  type MasterDataResourceDef,
  OutputMap,
  PT,
  Source,
  transactionSettingV2,
  UiCond,
  UiItem,
  UiSource,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField } from "../../../dsl/jaEnField";
import { liveDemoDependencies } from "../../../dsl/liveDemoDependencies";

import collectionSurface from "../../dsl/dependency-surface.json";

const collection = dependencyPackage(collectionSurface);

const SORT = collection.propertyId("CollectionItem", "sort");

const PIECES_PER_DUPLICATE = collection.propertyId("CollectionItem", "piecesPerDuplicate");

const KINDS = [
  { id: "dragon", sort: 1, piecesPerDuplicate: "5" },
  { id: "knight", sort: 2, piecesPerDuplicate: "5" },
  { id: "mage", sort: 3, piecesPerDuplicate: "3" },
  { id: "slime", sort: 4, piecesPerDuplicate: "2" },
  { id: "golem", sort: 5, piecesPerDuplicate: "10" },
] as const;

const UPGRADE_COST = 5;

const STARS_PER_UPGRADE = 1;

const STAR_INVENTORY = "Star";

// A demo kind adds the stars its upgrades gave, kept in this demo's own simple inventory.
const CollectionItem = defineOverlayDomainType("CollectionItem", collection.overlay("CollectionItem"), {
  properties: {
    stars: PT.int64().userData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "コレクション",
      description:
        "ライブデモの収集物です。欠片を使った強化で、種類ごとに星が増えます。",
    },
    en: {
      label: "Collection item",
      description: "A collectible of the live demo. Spending its pieces on an upgrade gives the kind a star.",
    },
  },
  localizedProperties: {
    stars: jaEnField(
      "星",
      "Stars",
      "欠片を使った強化で得た星の数です。",
      "Stars the kind has from upgrades paid with its pieces.",
      { ja: "個", en: "stars" }
    ),
  },
});

const StarItemModel = defineMasterDataResource({
  model: GS2.inventory.SimpleItemModel,
  mount: CollectionItem,
  bindings: { name: Bind.domainProperty(Source.direct(CollectionItem, "id")) },
});

const AcquireStar = defineActionTransform("AcquireCollectionStar", {
  category: "acquire",
  parameters: { itemName: { type: PT.ref(CollectionItem) } },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:AcquireSimpleItemsByUserId",
      resource: () => StarItemModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        "acquireCounts[0].itemName": OutputMap.parameter("itemName"),
        "acquireCounts[0].count": OutputMap.static(STARS_PER_UPGRADE),
      },
    },
  ],
});

// Starting a kind over takes back the owned one and zeroes its pieces and stars. GS2 refuses to take back a kind the
// player does not own, so the start-over of such a kind is refused as a whole and changes nothing.
const ReleaseCollectionItem = defineActionTransform("ReleaseCollectionItem", {
  category: "consume",
  parameters: { itemName: { type: PT.ref(CollectionItem) } },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:ConsumeItemSetByUserId",
      resource: {
        kind: "external",
        sourcePackageId: collection.packageId,
        resourceKind: "masterData",
        resourceId: collection.resourceId("inventory.ItemModel"),
      },
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        itemName: OutputMap.parameter("itemName"),
        consumeCount: OutputMap.static(1),
        itemSetName: OutputMap.static(null),
      },
    },
  ],
});

const ClearCollectionPieces = defineActionTransform("ClearCollectionPieces", {
  category: "acquire",
  parameters: { itemName: { type: PT.ref(CollectionItem) } },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:SetSimpleItemsByUserId",
      resource: {
        kind: "external",
        sourcePackageId: collection.packageId,
        resourceKind: "masterData",
        resourceId: collection.resourceId("inventory.SimpleItemModel"),
      },
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        "counts[0].itemName": OutputMap.parameter("itemName"),
        "counts[0].count": OutputMap.static(0),
      },
    },
  ],
});

const ClearCollectionStars = defineActionTransform("ClearCollectionStars", {
  category: "acquire",
  parameters: { itemName: { type: PT.ref(CollectionItem) } },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:SetSimpleItemsByUserId",
      resource: () => StarItemModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        "counts[0].itemName": OutputMap.parameter("itemName"),
        "counts[0].count": OutputMap.static(0),
      },
    },
  ],
});

const kindId = () => Arg.domainProperty("itemName", Source.direct(CollectionItem, "id"));

const acquireKind = (count: number) =>
  defineMasterDataResource({
    model: GS2.transaction.AcquireAction,
    mount: CollectionItem,
    actionProgram: ActionProgram.transform(collection.packageId, collection.transformId("AcquireCollectionItem"), [
      kindId(),
      Arg.static("count", count),
    ]),
  });

// Each press is a GS2-Exchange rate named after the kind, one namespace per press.
const GetOneRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: CollectionItem,
  bindings: { name: Bind.domainProperty(Source.direct(CollectionItem, "id")) },
  arrayChildren: { acquireActions: [acquireKind(1)] },
});

const GetThreeRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: CollectionItem,
  bindings: { name: Bind.domainProperty(Source.direct(CollectionItem, "id")) },
  arrayChildren: { acquireActions: [acquireKind(3)] },
});

// The package's upgrade shape: own the kind, spend its pieces, get what the upgrade gives.
const UpgradeRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: CollectionItem,
  bindings: { name: Bind.domainProperty(Source.direct(CollectionItem, "id")) },
  arrayChildren: {
    verifyActions: [
      defineMasterDataResource({
        model: GS2.transaction.VerifyAction,
        mount: CollectionItem,
        actionProgram: ActionProgram.transform(collection.packageId, collection.transformId("VerifyCollectionItemOwned"), [
          kindId(),
        ]),
      }),
    ],
    consumeActions: [
      defineMasterDataResource({
        model: GS2.transaction.ConsumeAction,
        mount: CollectionItem,
        actionProgram: ActionProgram.transform(collection.packageId, collection.transformId("ConsumeCollectionPieces"), [
          kindId(),
          Arg.static("count", UPGRADE_COST),
        ]),
      }),
    ],
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: CollectionItem,
        actionProgram: ActionProgram.transform(() => AcquireStar, [kindId()]),
      }),
    ],
  },
});

const StartOverRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: CollectionItem,
  bindings: { name: Bind.domainProperty(Source.direct(CollectionItem, "id")) },
  arrayChildren: {
    consumeActions: [
      defineMasterDataResource({
        model: GS2.transaction.ConsumeAction,
        mount: CollectionItem,
        actionProgram: ActionProgram.transform(() => ReleaseCollectionItem, [kindId()]),
      }),
    ],
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: CollectionItem,
        actionProgram: ActionProgram.transform(() => ClearCollectionPieces, [kindId()]),
      }),
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: CollectionItem,
        actionProgram: ActionProgram.transform(() => ClearCollectionStars, [kindId()]),
      }),
    ],
  },
});

// Every namespace that issues AcquireCollectionItem runs its actions one at a time, as the package asks.
const exchangeNamespace = (name: string, rateModel: MasterDataResourceDef) =>
  defineMasterDataResource({
    model: GS2.exchange.Namespace,
    bindings: {
      name: Bind.static(name),
      ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
      // Auto-run executes the transaction without a second client request after the exchange.
      transactionSettingV2: transactionSettingV2(),
    },
    children: [rateModel],
  });

const exchangeOnce = (targetResource: MasterDataResourceDef) => ({
  targetActionKey: "Gs2Exchange:RateModel.Exchange",
  targetResource,
  parameterOverrides: [{ parameterName: "count", source: { kind: "static" as const, value: 1 } }],
});

export const foundationEconomyCollectionDemo = definePackage({
  id: "foundation-economy-collection-demo",
  version: "0.0.1",
  display: {
    ja: {
      label: "コレクション（デモデータ）",
      description:
        "ライブデモ用の 5 種類の収集物と、1 体・3 体の入手、欠片を使った星の強化、種類ごとのやり直しの操作を提供します。",
    },
    en: {
      label: "Collection (demo data)",
      description:
        "Supplies the live demo's five collectible kinds and the presses that get one or three of a kind, spend its pieces on a star, and start the kind over.",
    },
  },
  dependencies: liveDemoDependencies(collection.packageId),
  domainTypes: [CollectionItem],
  actionTransforms: [AcquireStar, ReleaseCollectionItem, ClearCollectionPieces, ClearCollectionStars],
  instances: KINDS.map(({ id, sort, piecesPerDuplicate }) =>
    instance(CollectionItem, id, { [SORT]: sort, [PIECES_PER_DUPLICATE]: piecesPerDuplicate })
  ),
  delegatedActions: [
    { target: CollectionItem, methodName: "GetOne", action: exchangeOnce(GetOneRateModel) },
    { target: CollectionItem, methodName: "GetThree", action: exchangeOnce(GetThreeRateModel) },
    { target: CollectionItem, methodName: "Upgrade", action: exchangeOnce(UpgradeRateModel) },
    { target: CollectionItem, methodName: "StartOver", action: exchangeOnce(StartOverRateModel) },
  ],
  masterDataResources: [
    exchangeNamespace("CollectionGetOne", GetOneRateModel),
    exchangeNamespace("CollectionGetThree", GetThreeRateModel),
    exchangeNamespace("CollectionUpgrade", UpgradeRateModel),
    exchangeNamespace("CollectionStartOver", StartOverRateModel),
    defineMasterDataResource({
      model: GS2.inventory.Namespace,
      bindings: {
        name: Bind.static("CollectionStar"),
        ...Bind.nulls(
          "acquireScript",
          "consumeScript",
          "overflowScript",
          "simpleItemAcquireScript",
          "simpleItemConsumeScript",
          "bigItemAcquireScript",
          "bigItemConsumeScript",
          "logSetting"
        ),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [
        defineMasterDataResource({
          model: GS2.inventory.SimpleInventoryModel,
          bindings: { name: Bind.static(STAR_INVENTORY) },
          arrayChildren: { simpleItemModels: [StarItemModel] },
        }),
      ],
    }),
  ],
  userDataResources: [
    defineUserDataResource({
      model: GS2.inventory.SimpleItem,
      linkedMaster: StarItemModel,
      bindings: {
        count: Bind.domainProperties([Source.direct(CollectionItem, "stars")]),
        itemName: Bind.skip(),
        userId: Bind.skip(),
      },
    }),
  ],
  uiComponents: [
    defineUiComponent(CollectionItem, {
      items: [
        UiItem.templateLabel(
          "OwnedLabel",
          "{id}: owned, {pieces} pieces, {stars} stars",
          { id: UiSource.prop("id"), pieces: UiSource.prop("pieces"), stars: UiSource.prop("stars") },
          { name: "CollectionItem" }
        ),
        UiItem.templateLabel(
          "NotOwnedLabel",
          "{id}: not owned, {pieces} pieces",
          { id: UiSource.prop("id"), pieces: UiSource.prop("pieces") },
          { name: "CollectionItem" }
        ),
        UiItem.templateLabel(
          "RuleLabel",
          `Each duplicate: +{piecesPerDuplicate} pieces. Upgrade: ${UPGRADE_COST} pieces for a star.`,
          { piecesPerDuplicate: UiSource.prop("piecesPerDuplicate") },
          { name: "CollectionItem" }
        ),
        UiItem.activeToggle("OwnedActiveToggle", UiCond.gt(UiSource.prop("owned"), UiSource.lit(0)), {
          name: "CollectionItem",
        }),
        UiItem.activeToggle(
          "NotOwnedActiveToggle",
          UiCond.not(UiCond.gt(UiSource.prop("owned"), UiSource.lit(0))),
          { name: "CollectionItem" }
        ),
        UiItem.buttonAction("GetOneButton", "GetOne", undefined, { name: "CollectionItem" }),
        UiItem.buttonAction("GetThreeButton", "GetThree", undefined, { name: "CollectionItem" }),
        UiItem.buttonAction("UpgradeButton", "Upgrade", undefined, { name: "CollectionItem" }),
        UiItem.buttonAction("StartOverButton", "StartOver", undefined, { name: "CollectionItem" }),
      ],
    }),
  ],
});
