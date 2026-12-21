import {
  ActionProgram,
  Bind,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUiComponent,
  instance,
  PT,
  Source,
  transactionSettingV2,
  UiItem,
  UiSource,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import usageNotes from "./USAGE.md?raw";

const ExchangeShop = defineDomainType("ExchangeShop", {
  singleEntry: true,
  properties: {
    exchangeScriptId: PT.string().masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "交換所の設定",
      description:
        "交換所（GS2-Exchange の名前空間）の設定です。交換のたびに GS2-Script のスクリプトで交換を許すかを決めるときに使います。",
    },
    en: {
      label: "Exchange settings",
      description:
        "Settings of the exchange, the GS2-Exchange namespace. Use it to let a GS2-Script script decide whether each exchange is allowed.",
    },
  },
  localizedProperties: {
    id: jaEnId("交換所の設定", "exchange settings"),
    exchangeScriptId: jaEnField(
      "交換スクリプト",
      "Exchange script",
      "交換のたびに、交換の前に実行する GS2-Script のスクリプトの GRN（例 grn:gs2:{region}:{ownerId}:script:Game:script:ExchangeCheck）です。どの交換でも同じスクリプトが走るので、スクリプトの中で交換の名前（args.rateModel.name）を見て分けます。スクリプトが permit に false を返すと交換を断ります。スクリプトはゲームのパッケージで作ります。空なら交換をスクリプトで確かめません。",
      "GRN of the GS2-Script script run before each exchange, such as grn:gs2:{region}:{ownerId}:script:Game:script:ExchangeCheck. Every exchange runs the same script, so the script tells them apart by the exchange's name (args.rateModel.name). A script that returns permit false refuses the exchange. Make the script in the game's package. While it is empty, no script checks an exchange."
    ),
  },
});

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
  version: "0.0.2",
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
  domainTypes: [ExchangeShop, ExchangeRate],
  instances: [instance(ExchangeShop, "exchangeshop", {})],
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
      mount: ExchangeShop,
      bindings: {
        name: Bind.static("Exchange"),
        ...Bind.nulls("acquireAwaitScript"),
        // With no script the whole setting is unset, and the deploy leaves it out.
        exchangeScript: {
          triggerScriptId: Bind.domainProperty(Source.direct(ExchangeShop, "exchangeScriptId")),
          ...Bind.nulls("doneTriggerTargetType", "doneTriggerScriptId", "doneTriggerQueueNamespaceId"),
        },
        ...Bind.nulls("incrementalExchangeScript", "logSetting"),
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
