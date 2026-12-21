import {
  ActionProgram,
  Arg,
  Bind,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUiComponent,
  dependencyPackage,
  PT,
  Source,
  transactionSettingV2,
  UiItem,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import energySurface from "../../foundation-economy-energy/dsl/dependency-surface.json";

import usageNotes from "./USAGE.md?raw";

const energy = dependencyPackage(energySurface);

const EnergyProduct = defineDomainType("EnergyProduct", {
  properties: {
    energy: PT.ref(energy.type("Energy")).masterData().required(),
    recoveryValue: PT.int32().masterData().required(),
    maxValueBeforeRefill: PT.int32().assetDelivery(),
    consumeActions: PT.listOf(PT.consumeAction()).masterData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "スタミナ商品",
      description: "購入時に回復するスタミナ量、価格、購入制限を設定します。",
    },
    en: {
      label: "Stamina product",
      description: "Defines a stamina product's recovery amount, price, and purchase limits.",
    },
  },
  localizedProperties: {
      id: jaEnId("スタミナ商品", "stamina product"),
      energy: jaEnField(
        "回復対象",
        "Refilled stamina",
        "購入時に回復するスタミナです。",
        "The stamina this product refills when it is bought."
      ),
      recoveryValue: jaEnField(
        "回復量",
        "Recovery amount",
        "購入時に回復するスタミナ量です。",
        "Amount of stamina restored by purchasing this product.",
        { ja: "ポイント", en: "points" }
      ),
      maxValueBeforeRefill: jaEnField(
        "購入できるスタミナの上限",
        "Most stamina to buy at",
        "スタミナがこの値以下のときだけ購入できます。回復で上限を超えて切り捨てられないよう、保持できる量から回復量を引いた値にします。空欄なら制限しません。負の値ではいつも購入できません。",
        "The product can be bought only while the stamina is at most this. Set it to what the stamina can hold minus the recovery amount, so that no refill is cut off at the maximum. Leave it empty for no limit. A negative value refuses every purchase.",
        { ja: "ポイント", en: "points" }
      ),
      consumeActions: jaEnField(
        "購入コスト",
        "Purchase costs",
        "商品購入時に実行する消費アクションです。",
        "Consume actions executed to purchase the product."
      ),
    },
});

// Refuses the purchase while the stamina is above the product's limit, and checks nothing for a product without one.
// The condition holds for every int32, so it only leaves the output out when the product gives no limit: a limit the
// product sets applies as written, a negative one refusing every purchase.
const INT32_MIN = -2147483648;

const VerifyRefillFitsTransform = defineActionTransform("VerifyRefillFits", {
  category: "verify",
  parameters: {
    energy: { type: PT.ref(energy.type("Energy")) },
    maxValueBeforeRefill: { type: PT.int32(), required: false },
  },
  outputs: [
    {
      kind: "delegation",
      target: { transformPackageId: energy.packageId, transformId: energy.transformId("VerifyEnergyValueAtMost") },
      conditions: [{ sourceParameter: "maxValueBeforeRefill", operator: "gte", value: INT32_MIN }],
      arguments: {
        energy: { kind: "parameter", sourceParameter: "energy" },
        value: { kind: "parameter", sourceParameter: "maxValueBeforeRefill" },
      },
    },
  ],
});

const RateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: EnergyProduct,
  bindings: {
      name: Bind.domainProperty(Source.direct(EnergyProduct, "id")),
    },
  arrayChildren: {
    verifyActions: [
      defineMasterDataResource({
        model: GS2.transaction.VerifyAction,
        mount: EnergyProduct,
        actionProgram: ActionProgram.transform(VerifyRefillFitsTransform, [
          Arg.domainProperty("energy", Source.parent(Source.direct(EnergyProduct, "energy"))),
          Arg.domainProperty(
            "maxValueBeforeRefill",
            Source.parent(Source.direct(EnergyProduct, "maxValueBeforeRefill"))
          ),
        ]),
      }),
    ],
    acquireActions: [
      defineMasterDataResource({
  model: GS2.transaction.AcquireAction,
  mount: EnergyProduct,
  actionProgram: ActionProgram.transform(energy.packageId, energy.transformId("RecoveryEnergy"), [
            Arg.domainProperty("energy", Source.parent(Source.direct(EnergyProduct, "energy"))),
            Arg.domainProperty(
              "value",
              Source.parent(Source.direct(EnergyProduct, "recoveryValue"))
            ),
          ]),
}),
    ],
    consumeActions: [
      defineMasterDataResource({
  model: GS2.transaction.ConsumeAction,
  mount: EnergyProduct,
  actionProgram: ActionProgram.domainProperty(
            Source.parent(Source.direct(EnergyProduct, "consumeActions"))
          ),
}),
    ],
  },
});

export const microShopEnergy = definePackage({
  id: "micro-shop-energy",
  version: "0.0.4",
  usageNotes,
  display: {
    ja: { label: "スタミナショップ", description: "スタミナを回復する商品を販売します。" },
    en: { label: "Stamina Shop", description: "A shop that sells products to refill stamina." },
  },
  dependencies: {
    [energy.packageId]: "github:gs2io/gs2-studio-package",
  },
  domainTypes: [EnergyProduct],
  actionTransforms: [VerifyRefillFitsTransform],
  masterDataResources: [
    defineMasterDataResource({
  model: GS2.exchange.Namespace,
  bindings: {
        name: Bind.static("EnergyProduct"),
        ...Bind.nulls(
          "acquireAwaitScript",
          "exchangeScript",
          "incrementalExchangeScript",
          "logSetting"
        ),
        transactionSettingV2: transactionSettingV2(),
      },
  children: [
    RateModel,
  ],
}),
  ],
  delegatedActions: [
    // Charging and refilling run as one transaction, so a failed purchase changes neither.
    { target: EnergyProduct, methodName: "Buy", action: { targetActionKey: "Gs2Exchange:RateModel.Exchange", targetResource: RateModel, parameterOverrides: [{ parameterName: "count", source: { kind: "static", value: 1 } }] } },
  ],
  uiComponents: [
    defineUiComponent(EnergyProduct, {
  items: [
    UiItem.buttonAction("BuyButton", "Buy", undefined, { name: "EnergyProduct" }),
  ],
}),
  ],
});
