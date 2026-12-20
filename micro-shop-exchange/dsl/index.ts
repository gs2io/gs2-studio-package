import {
  ActionProgram,
  Bind,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUiComponent,
  PT,
  Source,
  transactionSettingV2,
  UiItem,
  UiSource,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import usageNotes from "./USAGE.md?raw";

const ExchangeRate = defineDomainType("ExchangeRate", {
  properties: {
    verifyActions: PT.listOf(PT.verifyAction()).masterData(),
    consumeActions: PT.listOf(PT.consumeAction()).masterData(),
    acquireActions: PT.listOf(PT.acquireAction()).masterData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "交換",
      description:
        "差し出すものと受け取るものの組です。交換の条件、支払い、受け取るものを設定します。",
    },
    en: {
      label: "Exchange",
      description:
        "One trade of what the player gives for what the player gets: its conditions, its cost and what it grants.",
    },
  },
  localizedProperties: {
    id: jaEnId("交換", "exchange"),
    verifyActions: jaEnField(
      "交換の条件",
      "Exchange conditions",
      "交換の前に確かめる検証アクションです。1 つでも通らなければ交換しません。",
      "Verify actions checked before the exchange. The exchange is refused when any of them fails."
    ),
    consumeActions: jaEnField(
      "差し出すもの",
      "Cost",
      "交換のときに実行する消費アクションです。",
      "Consume actions run when the player exchanges."
    ),
    acquireActions: jaEnField(
      "受け取るもの",
      "Rewards",
      "交換のときに実行する獲得アクションです。",
      "Acquire actions run when the player exchanges."
    ),
  },
});

// One rate per row, made of the row's own actions; GS2-Exchange runs them in one transaction and multiplies them by the count.
const RateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: ExchangeRate,
  bindings: {
    name: Bind.domainProperty(Source.direct(ExchangeRate, "id")),
    timingType: Bind.static("immediate"),
  },
  arrayChildren: {
    verifyActions: [
      defineMasterDataResource({
        model: GS2.transaction.VerifyAction,
        mount: ExchangeRate,
        actionProgram: ActionProgram.domainProperty(
          Source.parent(Source.direct(ExchangeRate, "verifyActions"))
        ),
      }),
    ],
    consumeActions: [
      defineMasterDataResource({
        model: GS2.transaction.ConsumeAction,
        mount: ExchangeRate,
        actionProgram: ActionProgram.domainProperty(
          Source.parent(Source.direct(ExchangeRate, "consumeActions"))
        ),
      }),
    ],
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: ExchangeRate,
        actionProgram: ActionProgram.domainProperty(
          Source.parent(Source.direct(ExchangeRate, "acquireActions"))
        ),
      }),
    ],
  },
});

export const microShopExchange = definePackage({
  id: "micro-shop-exchange",
  version: "0.0.1",
  usageNotes,
  display: {
    ja: {
      label: "交換所",
      description:
        "何かを差し出して何かを受け取る交換を扱います。イベントの交換所、ポイントや選択チケットの交換、消耗品の使用などに使えます。",
    },
    en: {
      label: "Exchange",
      description:
        "Trades of what a player gives for what the player gets, such as an event exchange, point and ticket exchanges, or using up an item.",
    },
  },
  domainTypes: [ExchangeRate],
  // The caller passes how many times to exchange; GS2-Exchange multiplies every action of the rate by it.
  delegatedActions: [
    {
      target: ExchangeRate,
      methodName: "Exchange",
      action: { targetActionKey: "Gs2Exchange:RateModel.Exchange", targetResource: RateModel },
    },
  ],
  masterDataResources: [
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static("Exchange"),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [RateModel],
    }),
  ],
  uiComponents: [
    defineUiComponent(ExchangeRate, {
      items: [
        UiItem.buttonAction("ExchangeButton", "Exchange", { count: UiSource.lit(1) }, { name: "ExchangeRate" }),
      ],
    }),
  ],
});
