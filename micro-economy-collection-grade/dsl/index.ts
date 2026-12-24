import {
  ActionProgram,
  Arg,
  Bind,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  defineOverlayDomainType,
  definePackage,
  defineUiComponent,
  defineUserDataResource,
  dependencyPackage,
  OutputMap,
  PT,
  scriptGrn,
  scriptSetting,
  Source,
  transactionSettingV2,
  UiItem,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import collectionSurface from "../../foundation-economy-collection/dsl/dependency-surface.json";

import usageNotes from "./USAGE.md?raw";

const collection = dependencyPackage(collectionSurface);

const CollectionItem = defineOverlayDomainType("CollectionItem", collection.overlay("CollectionItem"), {
  properties: {
    grade: PT.int64().userData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "コレクション",
      description: "プレイヤーが持つ種類ごとの現在のグレード（凸・覚醒の段）を管理します。",
    },
    en: {
      label: "Collection item",
      description: "Tracks the current grade (limit break, awakening step) of each kind a player owns.",
    },
  },
  localizedProperties: {
    grade: jaEnField(
      "現在グレード",
      "Current grade",
      "この種類のいまのグレードです。一度も上げていなければ 0 です。",
      "The kind's current grade, 0 until it is first raised.",
      { ja: "段階", en: "grades" }
    ),
  },
});

const CollectionGradeUp = defineDomainType("CollectionGradeUp", {
  properties: {
    item: PT.ref(collection.type("CollectionItem")).assetDelivery().required(),
    fromGrade: PT.int64().assetDelivery().required(),
    pieces: PT.int32().assetDelivery().required(),
    verifyActions: PT.listOf(PT.verifyAction()).masterData(),
    consumeActions: PT.listOf(PT.consumeAction()).masterData(),
    acquireActions: PT.listOf(PT.acquireAction()).masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "グレードアップ",
      description:
        "ある種類を、あるグレードから 1 つ上げるときの欠片の数と、追加の条件・代価・報酬を設定します。",
    },
    en: {
      label: "Grade up",
      description:
        "Defines the pieces, and any extra conditions, costs and rewards, of raising one kind from one grade to the next.",
    },
  },
  localizedProperties: {
    id: jaEnId("グレードアップ", "grade up"),
    item: jaEnField(
      "対象の種類",
      "Kind",
      "グレードを上げる種類（foundation-economy-collection の CollectionItem の行）です。",
      "The kind whose grade this row raises (a CollectionItem row of foundation-economy-collection)."
    ),
    fromGrade: jaEnField(
      "上げる前のグレード",
      "From grade",
      "この行で上げられる、上げる前のグレードです。種類のグレードがちょうどこの値のときだけ、1 つ上げられます。一度も上げていない種類は 0 です。最後のグレードからの行は書きません。",
      "The grade this row raises from. Only a kind at exactly this grade is raised, by one. A kind never raised is at 0. Write no row from the last grade.",
      { ja: "段階", en: "grades" }
    ),
    pieces: jaEnField(
      "必要な欠片",
      "Pieces",
      "グレードを上げるときに払う、その種類の欠片の数です。1 以上を書きます。",
      "Pieces of the kind spent to raise the grade. Set 1 or more.",
      { ja: "個", en: "pieces" }
    ),
    verifyActions: jaEnField(
      "追加の条件",
      "Extra conditions",
      "グレードを上げる前に確かめる検証アクションです。種類を持っていることと、グレードが上げる前のグレードと一致することはパッケージが確かめるので、それ以外の条件を書きます。",
      "Verify actions checked before the grade is raised. The package already checks that the player owns the kind and that its grade is the row's from grade: add only conditions of your own."
    ),
    consumeActions: jaEnField(
      "追加の代価",
      "Extra costs",
      "欠片のほかに払う消費アクションです。",
      "Consume actions paid besides the pieces."
    ),
    acquireActions: jaEnField(
      "追加の報酬",
      "Extra rewards",
      "グレードを上げたときに、グレードのほかに渡す入手アクションです。",
      "Acquire actions given besides the grade when it is raised."
    ),
  },
});

// One stack per kind whose count is the kind's grade, in the package's own inventory.
const GradeItemModel = defineMasterDataResource({
  model: GS2.inventory.SimpleItemModel,
  mount: CollectionItem,
  bindings: {
    name: Bind.domainProperty(Source.direct(CollectionItem, "id")),
  },
});

const SCRIPT_NAMESPACE = "CollectionGradeScript";

const REFUSE_CONSUME_SCRIPT = "RefuseGradeConsume";

const GradeInventoryModel = defineMasterDataResource({
  model: GS2.inventory.SimpleInventoryModel,
  bindings: {
    name: Bind.static("CollectionGrade"),
  },
  arrayChildren: {
    simpleItemModels: [GradeItemModel],
  },
});

const RaiseCollectionGradeTransform = defineActionTransform("RaiseCollectionGrade", {
  category: "acquire",
  parameters: {
    itemName: { type: PT.ref(CollectionItem) },
    count: { type: PT.int32(), description: "Grades to add to the kind." },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:AcquireSimpleItemsByUserId",
      resource: () => GradeItemModel,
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

const VerifyCollectionGradeEqualsTransform = defineActionTransform("VerifyCollectionGradeEquals", {
  category: "verify",
  parameters: {
    itemName: { type: PT.ref(CollectionItem) },
    grade: {
      type: PT.int64(),
      description: "Passes while the kind's grade is exactly this. A kind never raised is at 0.",
    },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:VerifySimpleItemByUserId",
      resource: () => GradeItemModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        itemName: OutputMap.parameter("itemName"),
        verifyType: OutputMap.static("equal"),
        count: OutputMap.parameter("grade"),
        multiplyValueSpecifyingQuantity: OutputMap.static(false),
      },
    },
  ],
});

const VerifyCollectionGradeReachedTransform = defineActionTransform("VerifyCollectionGradeReached", {
  category: "verify",
  parameters: {
    itemName: { type: PT.ref(CollectionItem) },
    grade: {
      type: PT.int64(),
      description: "Passes while the kind's grade is at least this. A kind never raised is at 0, owned or not.",
    },
  },
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Inventory:VerifySimpleItemByUserId",
      resource: () => GradeItemModel,
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        inventoryName: OutputMap.resourceKey(),
        userId: OutputMap.placeholder("#{userId}"),
        itemName: OutputMap.parameter("itemName"),
        verifyType: OutputMap.static("greaterEqual"),
        count: OutputMap.parameter("grade"),
        multiplyValueSpecifyingQuantity: OutputMap.static(false),
      },
    },
  ],
});

const rowItem = () => Source.parent(Source.direct(CollectionGradeUp, "item"));

// One rate per row. The ownership check grows with the exchange's count and a player owns at most one of a kind, so it
// also keeps the count at 1; the grade check then lets a row pass only at its from grade. The package's checks, costs
// and rewards come first, then the author's.
const GradeUpRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: CollectionGradeUp,
  bindings: {
    name: Bind.domainProperty(Source.direct(CollectionGradeUp, "id")),
    timingType: Bind.static("immediate"),
  },
  arrayChildren: {
    verifyActions: [
      defineMasterDataResource({
        model: GS2.transaction.VerifyAction,
        mount: CollectionGradeUp,
        actionProgram: ActionProgram.transform(
          collection.packageId,
          collection.transformId("VerifyCollectionItemOwned"),
          [Arg.domainProperty("itemName", rowItem())]
        ),
      }),
      defineMasterDataResource({
        model: GS2.transaction.VerifyAction,
        mount: CollectionGradeUp,
        actionProgram: ActionProgram.transform(VerifyCollectionGradeEqualsTransform, [
          Arg.domainProperty("itemName", rowItem()),
          Arg.domainProperty("grade", Source.parent(Source.direct(CollectionGradeUp, "fromGrade"))),
        ]),
      }),
      defineMasterDataResource({
        model: GS2.transaction.VerifyAction,
        mount: CollectionGradeUp,
        actionProgram: ActionProgram.domainProperty(
          Source.parent(Source.direct(CollectionGradeUp, "verifyActions"))
        ),
      }),
    ],
    consumeActions: [
      defineMasterDataResource({
        model: GS2.transaction.ConsumeAction,
        mount: CollectionGradeUp,
        actionProgram: ActionProgram.transform(
          collection.packageId,
          collection.transformId("ConsumeCollectionPieces"),
          [
            Arg.domainProperty("itemName", rowItem()),
            Arg.domainProperty("count", Source.parent(Source.direct(CollectionGradeUp, "pieces"))),
          ]
        ),
      }),
      defineMasterDataResource({
        model: GS2.transaction.ConsumeAction,
        mount: CollectionGradeUp,
        actionProgram: ActionProgram.domainProperty(
          Source.parent(Source.direct(CollectionGradeUp, "consumeActions"))
        ),
      }),
    ],
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: CollectionGradeUp,
        actionProgram: ActionProgram.transform(RaiseCollectionGradeTransform, [
          Arg.domainProperty("itemName", rowItem()),
          Arg.static("count", 1),
        ]),
      }),
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: CollectionGradeUp,
        actionProgram: ActionProgram.domainProperty(
          Source.parent(Source.direct(CollectionGradeUp, "acquireActions"))
        ),
      }),
    ],
  },
});

export const microEconomyCollectionGrade = definePackage({
  id: "micro-economy-collection-grade",
  version: "0.0.3",
  usageNotes,
  display: {
    ja: {
      label: "コレクションのグレードアップ",
      description:
        "コレクションの種類ごとに、欠片を払ってグレード（凸・覚醒の段）を 1 つずつ上げます。段ごとに必要な欠片と追加の代価を設定できます。",
    },
    en: {
      label: "Collection Grades",
      description:
        "Raises the grade (limit break, awakening step) of each collection kind one step at a time for its pieces, with per-step pieces and extra costs.",
    },
  },
  dependencies: {
    "foundation-economy-collection": "github:gs2io/gs2-studio-package",
  },
  domainTypes: [CollectionItem, CollectionGradeUp],
  // Upgrade runs the row's rate once; the row names the kind, so the button needs no argument.
  delegatedActions: [
    {
      target: CollectionGradeUp,
      methodName: "Upgrade",
      action: {
        targetActionKey: "Gs2Exchange:RateModel.Exchange",
        targetResource: GradeUpRateModel,
        parameterOverrides: [{ parameterName: "count", source: { kind: "static", value: 1 } }],
      },
    },
  ],
  masterDataResources: [
    defineMasterDataResource({
      model: GS2.script.Namespace,
      bindings: {
        name: Bind.static(SCRIPT_NAMESPACE),
        ...Bind.nulls("logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [
        defineMasterDataResource({
          model: GS2.script.Script,
          bindings: {
            name: Bind.static(REFUSE_CONSUME_SCRIPT),
            description: Bind.static("Refuses every consumption of a collection grade, so that a grade only goes up."),
            script: Bind.static("result = { permit = false }\n"),
          },
        }),
      ],
    }),
    defineMasterDataResource({
      model: GS2.inventory.Namespace,
      bindings: {
        name: Bind.static("CollectionGrade"),
        // A grade only goes up: refusing every consumption keeps a player from lowering a grade with GS2-Inventory's
        // own consume API to raise it, and earn its rewards, again. The package never consumes a grade itself.
        simpleItemConsumeScript: scriptSetting({
          triggerScriptId: scriptGrn(SCRIPT_NAMESPACE, REFUSE_CONSUME_SCRIPT),
        }),
        ...Bind.nulls(
          "acquireScript",
          "consumeScript",
          "overflowScript",
          "simpleItemAcquireScript",
          "bigItemAcquireScript",
          "bigItemConsumeScript",
          "logSetting"
        ),
        transactionSettingV2: transactionSettingV2(),
      },
      locked: {
        simpleItemConsumeScript: {
          ja: "グレードを下げて報酬を受け取り直すことを防ぐスクリプトを呼ぶため",
          en: "It calls the script that keeps a player from lowering a grade to earn its rewards again",
        },
      },
      children: [GradeInventoryModel],
    }),
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static("CollectionGradeUp"),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [GradeUpRateModel],
    }),
  ],
  userDataResources: [
    defineUserDataResource({
      model: GS2.inventory.SimpleItem,
      linkedMaster: GradeItemModel,
      bindings: {
        count: Bind.domainProperties([Source.direct(CollectionItem, "grade")]),
        itemName: Bind.skip(),
        userId: Bind.skip(),
      },
    }),
  ],
  actionTransforms: [
    RaiseCollectionGradeTransform,
    VerifyCollectionGradeEqualsTransform,
    VerifyCollectionGradeReachedTransform,
  ],
  uiComponents: [
    defineUiComponent(CollectionGradeUp, {
      items: [UiItem.buttonAction("UpgradeButton", "Upgrade", undefined, { name: "CollectionGradeUp" })],
    }),
  ],
});
