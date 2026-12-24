import {
  Bind,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUserDataResource,
  OutputMap,
  PT,
  scriptGrn,
  scriptSetting,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import acquireCollectionItemLua from "./scripts/acquire-collection-item.lua?raw";
import usageNotes from "./USAGE.md?raw";

const CollectionItem = defineDomainType("CollectionItem", {
  properties: {
    sort: PT.int32().masterData().required(),
    piecesPerDuplicate: PT.string().masterData().required(),
    owned: PT.int64().userData(),
    propertyId: PT.string().userData(),
    pieces: PT.int64().userData().required(),
  },
  // A collection book lists the kinds in the order the game gives them.
  sort: { key: "sort", direction: "asc" },
  localizedDisplay: {
    ja: {
      label: "コレクション",
      description:
        "1 種類につき 1 体だけ持てる収集物です。1 行が 1 種類で、被った分はその種類の欠片になります。",
    },
    en: {
      label: "Collection item",
      description:
        "A collectible a player owns at most one of per kind. Each row is one kind, and a duplicate turns into pieces of it.",
    },
  },
  localizedProperties: {
    id: jaEnId("コレクションの種類", "collection item kind"),
    sort: jaEnField(
      "表示順",
      "Sort order",
      "一覧で使う並び順の値です。",
      "Value used to order the kinds in lists."
    ),
    piecesPerDuplicate: jaEnField(
      "被り 1 体ぶんの欠片",
      "Pieces per duplicate",
      "すでに持っている種類を入手したときに、1 体ぶんの代わりに渡す欠片の数です。1 以上の整数を入れます。それ以外の値の種類は、被ったときに入手ごと失敗します。",
      "Pieces given in place of each duplicate of a kind the player already owns. Set a whole number of 1 or more: acquiring a duplicate of a kind with another value fails.",
      { ja: "個", en: "pieces" }
    ),
    owned: jaEnField(
      "所持数",
      "Owned",
      "この種類を持っていれば 1、持っていなければ空です。",
      "1 while the player owns the kind, empty otherwise."
    ),
    propertyId: jaEnField(
      "所持品 ID",
      "Owned item ID",
      "持っているこの種類の識別子（GS2-Inventory のアイテムセットの GRN）です。編成などで持っている 1 体を指すときに使います。持っていなければ空です。",
      "Identifier of the owned item of this kind (its GS2-Inventory item set GRN), to point at it from a formation and the like. Empty while the player does not own the kind."
    ),
    pieces: jaEnField(
      "欠片の数",
      "Pieces",
      "この種類の欠片を持っている数です。",
      "Number of pieces of this kind the player owns.",
      { ja: "個", en: "pieces" }
    ),
  },
});

const SCRIPT_NAMESPACE = "CollectionScript";

const ACQUIRE_SCRIPT = "AcquireCollectionItem";

// The acquire script gives pieces to this inventory by name, so the two must stay equal.
const PIECE_INVENTORY = "CollectionPiece";

const CollectionItemModel = defineMasterDataResource({
  model: GS2.inventory.ItemModel,
  mount: CollectionItem,
  bindings: {
    name: Bind.domainProperty(Source.direct(CollectionItem, "id")),
    // The acquire script reads the pieces per duplicate from here.
    metadata: Bind.domainProperty(Source.direct(CollectionItem, "piecesPerDuplicate")),
    sortValue: Bind.domainProperty(Source.direct(CollectionItem, "sort")),
    // One of a kind in one stack; the acquire script turns every other one into pieces before GS2 stacks it.
    stackingLimit: Bind.static(1),
    allowMultipleStacks: Bind.static(false),
  },
});

const CollectionInventoryModel = defineMasterDataResource({
  model: GS2.inventory.InventoryModel,
  bindings: {
    name: Bind.static("Collection"),
    // Each kind owned takes one slot and an inventory model holds at most 1000 item models, so no player runs out of
    // room; GS2 drops an item that finds no slot without an error, after the script has turned its duplicates into pieces.
    initialCapacity: Bind.static(1000),
    maxCapacity: Bind.static(1000),
  },
  arrayChildren: {
    itemModels: [CollectionItemModel],
  },
});

const PieceItemModel = defineMasterDataResource({
  model: GS2.inventory.SimpleItemModel,
  mount: CollectionItem,
  bindings: {
    name: Bind.domainProperty(Source.direct(CollectionItem, "id")),
  },
});

const PieceInventoryModel = defineMasterDataResource({
  model: GS2.inventory.SimpleInventoryModel,
  bindings: {
    name: Bind.static(PIECE_INVENTORY),
  },
  arrayChildren: {
    simpleItemModels: [PieceItemModel],
  },
});

const AcquireCollectionItemTransform = defineActionTransform("AcquireCollectionItem", {
  category: "acquire",
  parameters: {
    itemName: { type: PT.ref(CollectionItem) },
    count: {
      type: PT.int32(),
      description:
        "How many of the kind to give. The player keeps one when they do not own the kind yet, and every other one turns into `piecesPerDuplicate` pieces of the kind.",
    },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:AcquireItemSetByUserId",
      resource: () => CollectionItemModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        itemName: OutputMap.parameter("itemName"),
        userId: OutputMap.placeholder("#{userId}"),
        acquireCount: OutputMap.parameter("count"),
        expiresAt: OutputMap.static(null),
        createNewItemSet: OutputMap.static(null),
        itemSetName: OutputMap.static(null),
      },
    },
  ],
});

const AcquireCollectionPiecesTransform = defineActionTransform("AcquireCollectionPieces", {
  category: "acquire",
  parameters: {
    itemName: { type: PT.ref(CollectionItem) },
    count: {
      type: PT.int32(),
      description: "Pieces of the kind to give, whether or not the player owns the kind.",
    },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:AcquireSimpleItemsByUserId",
      resource: () => PieceItemModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        "acquireCounts[0].itemName": OutputMap.parameter("itemName"),
        "acquireCounts[0].count": OutputMap.parameter("count"),
      },
    },
  ],
});

const ConsumeCollectionPiecesTransform = defineActionTransform("ConsumeCollectionPieces", {
  category: "consume",
  parameters: {
    itemName: { type: PT.ref(CollectionItem) },
    count: { type: PT.int32(), description: "Pieces of the kind to spend." },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:ConsumeSimpleItemsByUserId",
      resource: () => PieceItemModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        "consumeCounts[0].itemName": OutputMap.parameter("itemName"),
        "consumeCounts[0].count": OutputMap.parameter("count"),
      },
    },
  ],
});

const VerifyCollectionPiecesTransform = defineActionTransform("VerifyCollectionPieces", {
  category: "verify",
  parameters: {
    itemName: { type: PT.ref(CollectionItem) },
    count: {
      type: PT.int64(),
      description:
        "Passes while the player owns at least this many pieces of the kind. A kind the player has no piece of counts as 0.",
    },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:VerifySimpleItemByUserId",
      resource: () => PieceItemModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        itemName: OutputMap.parameter("itemName"),
        verifyType: OutputMap.static("greaterEqual"),
        count: OutputMap.parameter("count"),
        multiplyValueSpecifyingQuantity: OutputMap.static(false),
      },
    },
  ],
});

// A player owns at most one of a kind, so asking for one per exchanged or bought unit passes only for a single unit: the
// ownership check also keeps a modified client from multiplying what an exchange spends and gives.
const VerifyCollectionItemOwnedTransform = defineActionTransform("VerifyCollectionItemOwned", {
  category: "verify",
  parameters: {
    itemName: {
      type: PT.ref(CollectionItem),
      description:
        "Kind that passes while the player owns it. The check grows with the count of the exchange or purchase it is in, and a player owns at most one of a kind, so it passes only for a count of 1.",
    },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:VerifyItemSetByUserId",
      resource: () => CollectionItemModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        inventoryName: OutputMap.resourceKey(),
        itemName: OutputMap.parameter("itemName"),
        verifyType: OutputMap.static("greaterEqual"),
        itemSetName: OutputMap.static(null),
        count: OutputMap.static(1),
        multiplyValueSpecifyingQuantity: OutputMap.static(true),
      },
    },
  ],
});

export const foundationEconomyCollection = definePackage({
  id: "foundation-economy-collection",
  version: "0.0.5",
  usageNotes,
  display: {
    ja: {
      label: "コレクション",
      description:
        "1 種類につき 1 体だけ持てる収集物を扱います。被った分は、その種類の欠片に変わります。",
    },
    en: {
      label: "Collection",
      description:
        "Handles collectibles a player owns one of per kind, turning each duplicate into pieces of its kind.",
    },
  },
  domainTypes: [CollectionItem],
  masterDataResources: [
    defineMasterDataResource({
      model: GS2.script.Namespace,
      bindings: {
        name: Bind.static(SCRIPT_NAMESPACE),
        ...Bind.nulls("logSetting"),
        // Commits the pieces the acquire script gives inside the acquisition that runs it.
        transactionSettingV2: transactionSettingV2(),
      },
      children: [
        defineMasterDataResource({
          model: GS2.script.Script,
          bindings: {
            name: Bind.static(ACQUIRE_SCRIPT),
            description: Bind.static("Keeps one of each kind and turns every duplicate into pieces."),
            script: Bind.static(acquireCollectionItemLua),
            // The script sends item names back to GS2 (the item model read, the pieces' request); a numeric-looking row id
            // must stay a string.
            disableStringNumberToNumber: Bind.static(true),
          },
        }),
      ],
    }),
    defineMasterDataResource({
      model: GS2.inventory.Namespace,
      bindings: {
        name: Bind.static("Collection"),
        acquireScript: scriptSetting({
          triggerScriptId: scriptGrn(SCRIPT_NAMESPACE, ACQUIRE_SCRIPT),
        }),
        ...Bind.nulls(
          "consumeScript",
          "overflowScript",
          "simpleItemAcquireScript",
          "simpleItemConsumeScript",
          "bigItemAcquireScript",
          "bigItemConsumeScript",
          "logSetting"
        ),
        // Runs the acquire script's pieces in the acquisition's own transaction, so they are taken back with it.
        transactionSettingV2: transactionSettingV2(),
      },
      locked: {
        acquireScript: {
          ja: "重複して入手したコレクションを欠片に変えるスクリプトを呼ぶため",
          en: "It calls the script that turns a duplicate of a collection into pieces",
        },
      },
      children: [CollectionInventoryModel, PieceInventoryModel],
    }),
  ],
  userDataResources: [
    defineUserDataResource({
      model: GS2.inventory.ItemSet,
      linkedMaster: CollectionItemModel,
      bindings: {
        count: Bind.domainProperties([Source.direct(CollectionItem, "owned")]),
        itemSetId: Bind.domainProperties([Source.direct(CollectionItem, "propertyId")]),
        inventoryName: Bind.skip(),
        itemName: Bind.skip(),
        name: Bind.skip(),
        sortValue: Bind.skip(),
        userId: Bind.skip(),
      },
    }),
    defineUserDataResource({
      model: GS2.inventory.SimpleItem,
      linkedMaster: PieceItemModel,
      bindings: {
        count: Bind.domainProperties([Source.direct(CollectionItem, "pieces")]),
        itemName: Bind.skip(),
        userId: Bind.skip(),
      },
    }),
  ],
  actionTransforms: [
    AcquireCollectionItemTransform,
    AcquireCollectionPiecesTransform,
    ConsumeCollectionPiecesTransform,
    VerifyCollectionPiecesTransform,
    VerifyCollectionItemOwnedTransform,
  ],
});
