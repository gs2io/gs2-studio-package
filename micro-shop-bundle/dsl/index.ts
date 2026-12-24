import {
  ActionProgram,
  Arg,
  Bind,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  dependencyPackage,
  instance,
  PT,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import currencySurface from "../../foundation-economy-currency/dsl/dependency-surface.json";

import scheduleSurface from "../../foundation-economy-schedule/dsl/dependency-surface.json";

import usageNotes from "./USAGE.md?raw";

const currency = dependencyPackage(currencySurface);

const schedule = dependencyPackage(scheduleSurface);

const BundleShop = defineDomainType("BundleShop", {
  singleEntry: true,
  properties: {
    buyScriptId: PT.string().masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "パックの売り場",
      description:
        "パックの売り場（GS2-Showcase の名前空間）の設定です。購入のたびに GS2-Script のスクリプトで購入を許すかを決めるときに使います。",
    },
    en: {
      label: "Bundle shop",
      description:
        "Settings of the bundle shop, the GS2-Showcase namespace. Use it to let a GS2-Script script decide whether each purchase is allowed.",
    },
  },
  localizedProperties: {
    id: jaEnId("パックの売り場", "bundle shop"),
    buyScriptId: jaEnField(
      "購入スクリプト",
      "Buy script",
      "購入のたびに実行する GS2-Script のスクリプトの GRN（例 grn:gs2:{region}:{ownerId}:script:Game:script:BundleBuy）です。スクリプトが permit に false を返すと購入を断ります。スクリプトはゲームのパッケージで作ります。空なら購入をスクリプトで確かめません。",
      "GRN of the GS2-Script script run for each purchase, such as grn:gs2:{region}:{ownerId}:script:Game:script:BundleBuy. A script that returns permit false refuses the purchase. Make the script in the game's package. While it is empty, no script checks a purchase."
    ),
  },
});

const BundleProduct = defineDomainType("BundleProduct", {
  properties: {
    // The receipt action reads it beside the row's own consume actions, so the game cannot decode it from master data: the
    // game reads it from the row's asset.
    storeProduct: PT.ref(currency.type("StoreProduct")).assetDelivery().required(),
    schedule: PT.ref(schedule.type("Schedule")).assetDelivery(),
    consumeActions: PT.listOf(PT.consumeAction()).masterData(),
    acquireActions: PT.listOf(PT.acquireAction()).masterData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "パック",
      description:
        "現実のお金で買うパックです。ストア商品、販売期間、購入の条件と中身を設定します。",
    },
    en: {
      label: "Bundle",
      description:
        "A bundle bought with real money: its store product, sales period, purchase conditions and contents.",
    },
  },
  localizedProperties: {
    id: jaEnId("パック", "bundle"),
    storeProduct: jaEnField(
      "ストア商品",
      "Store product",
      "このパックとして App Store・Google Play で売る商品です。購入のたびにこの商品のレシートを検証します。",
      "Product sold on the App Store and Google Play as this bundle. Each purchase verifies a receipt of this product."
    ),
    schedule: jaEnField(
      "販売期間",
      "Sales period",
      "このパックを売る期間のスケジュールです。空ならいつでも買えます。",
      "Schedule during which this bundle is sold. While it is empty, the bundle can be bought at any time."
    ),
    consumeActions: jaEnField(
      "購入の条件",
      "Purchase conditions",
      "レシートの検証のあとに、購入と同じトランザクションで実行する消費アクションです。購入回数の上限などに使います。",
      "Consume actions run after the receipt is verified, in the same transaction as the purchase, such as a purchase count limit."
    ),
    acquireActions: jaEnField(
      "パックの中身",
      "Bundle contents",
      "購入したときに実行する獲得アクションです。",
      "Acquire actions run when the bundle is bought."
    ),
  },
});

// One display item per bundle row: its sales item verifies the store receipt first, then runs the row's own actions.
const DisplayItem = defineMasterDataResource({
  model: GS2.showcase.DisplayItem,
  mount: BundleProduct,
  bindings: {
    displayItemId: Bind.domainProperty(Source.direct(BundleProduct, "id")),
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
      directive: Bind.domainProperty(Source.direct(BundleProduct, "schedule")),
    },
  ],
  arrayChildren: {
    salesItem: [
      defineMasterDataResource({
        model: GS2.showcase.SalesItem,
        mount: BundleProduct,
        bindings: {
          metadata: Bind.static(""),
          name: Bind.domainProperty(Source.direct(BundleProduct, "id")),
        },
        arrayChildren: {
          consumeActions: [
            defineMasterDataResource({
              model: GS2.transaction.ConsumeAction,
              mount: BundleProduct,
              actionProgram: ActionProgram.transform(
                currency.packageId,
                currency.transformId("VerifyReceipt"),
                [
                  Arg.domainProperty(
                    "contentName",
                    Source.parent(Source.direct(BundleProduct, "storeProduct"))
                  ),
                ]
              ),
            }),
            defineMasterDataResource({
              model: GS2.transaction.ConsumeAction,
              mount: BundleProduct,
              actionProgram: ActionProgram.domainProperty(
                Source.parent(Source.direct(BundleProduct, "consumeActions"))
              ),
            }),
          ],
          acquireActions: [
            defineMasterDataResource({
              model: GS2.transaction.AcquireAction,
              mount: BundleProduct,
              actionProgram: ActionProgram.domainProperty(
                Source.parent(Source.direct(BundleProduct, "acquireActions"))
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
    name: Bind.static("Bundle"),
    salesPeriodEventId: Bind.null(),
  },
  arrayChildren: {
    displayItems: [DisplayItem],
  },
});

export const microShopBundle = definePackage({
  id: "micro-shop-bundle",
  version: "0.0.2",
  usageNotes,
  display: {
    ja: {
      label: "パックの売り場",
      description:
        "現実のお金で買うパック（スタートダッシュパックなど）を売ります。パックごとに販売期間・購入回数の上限・中身を設定できます。",
    },
    en: {
      label: "Bundle Shop",
      description:
        "Sells bundles bought with real money, such as a starter pack, each with its own sales period, purchase limits and contents.",
    },
  },
  dependencies: {
    [currency.packageId]: "github:gs2io/gs2-studio-package",
    [schedule.packageId]: "github:gs2io/gs2-studio-package",
  },
  domainTypes: [BundleShop, BundleProduct],
  instances: [instance(BundleShop, "bundleshop", {})],
  // The generated Buy buys one bundle; GS2 refuses two or more anyway, as one transaction verifies only one receipt.
  delegatedActions: [
    {
      target: BundleProduct,
      methodName: "Buy",
      action: {
        targetActionKey: "Gs2Showcase:DisplayItem.Buy",
        targetResource: DisplayItem,
        parameterOverrides: [{ parameterName: "quantity", source: { kind: "static", value: 1 } }],
      },
    },
  ],
  masterDataResources: [
    defineMasterDataResource({
      model: GS2.showcase.Namespace,
      mount: BundleShop,
      bindings: {
        name: Bind.static("Bundle"),
        // With no script the whole setting is unset, and the deploy leaves it out.
        buyScript: {
          triggerScriptId: Bind.domainProperty(Source.direct(BundleShop, "buyScriptId")),
          ...Bind.nulls("doneTriggerTargetType", "doneTriggerScriptId", "doneTriggerQueueNamespaceId"),
        },
        logSetting: Bind.null(),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [Showcase],
    }),
  ],
});
