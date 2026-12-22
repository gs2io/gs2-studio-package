import {
  Bind,
  defineMasterDataResource,
  defineOverlayDomainType,
  definePackage,
  defineUiComponent,
  dependencyPackage,
  instance,
  PT,
  Source,
  transactionSettingV2,
  UiItem,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField } from "../../../dsl/jaEnField";
import { liveDemoDependencies } from "../../../dsl/liveDemoDependencies";

import serialCodeSurface from "../../dsl/dependency-surface.json";

import currencySurface from "../../../foundation-economy-currency/dsl/dependency-surface.json";

const serialCode = dependencyPackage(serialCodeSurface);

const currency = dependencyPackage(currencySurface);

const DEMO_PACKAGE_ID = "micro-liveops-serial-code-demo";

const CAMPAIGN_CODE = "WELCOME2026";

const REWARD_COINS = 100;

const WALLET_SLOT = 0;

// The campaign's rewards are the package's: the demo adds its coins to them, and the package's redemption pays them.
const SerialCodeCampaign = defineOverlayDomainType(
  "SerialCodeCampaign",
  serialCode.overlay("SerialCodeCampaign"),
  {
    properties: {
      coins: PT.int32().masterData().required(),
    },
    actionPropertyTransforms: prop => [
      {
        targetProperty: "acquireActions",
        mode: "append",
        ...currency.transformCall("DepositFreeCurrency", {
          slot: { kind: "static", value: WALLET_SLOT },
          count: prop("coins"),
        }),
      },
    ],
    localizedDisplay: {
      ja: {
        label: "コードキャンペーン",
        description: "ライブデモのキャンペーンです。報酬に無償のコインを付けます。",
      },
      en: {
        label: "Code campaign",
        description: "The live demo's campaign, which pays free coins as its reward.",
      },
    },
    localizedProperties: {
      coins: jaEnField(
        "報酬コイン",
        "Reward coins",
        "このキャンペーンのコードを引き換えたときに受け取る無償のコインです。",
        "Free coins received on redeeming a code of this campaign.",
        { ja: "枚", en: "coins" }
      ),
    },
  }
);

// The package's redemption row, which the demo's page shows with its rule and the code panel.
const SerialCodeRedemption = defineOverlayDomainType(
  "SerialCodeRedemption",
  serialCode.overlay("SerialCodeRedemption"),
  {
    localizedDisplay: {
      ja: {
        label: "コードの引き換え",
        description: "ライブデモのコードの引き換えと、引き換えのやり直しです。",
      },
      en: {
        label: "Code redemption",
        description: "The live demo's code redemption, and starting it over.",
      },
    },
  }
);

// Clears the visitor's redemption of the campaign code through the package's transform, so they can redeem it again.
const StartOverRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: SerialCodeRedemption,
  bindings: {
    name: Bind.domainProperty(Source.direct(SerialCodeRedemption, "id")),
    timingType: Bind.static("immediate"),
  },
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: SerialCodeRedemption,
        actionProgram: serialCode.transformProgram("ClearSerialCodeRedemption", {
          code: { kind: "static", value: CAMPAIGN_CODE },
        }),
      }),
    ],
  },
});

export const microLiveopsSerialCodeDemo = definePackage({
  id: DEMO_PACKAGE_ID,
  version: "0.0.2",
  display: {
    ja: {
      label: "シリアルコード（デモデータ）",
      description:
        "ライブデモ用に、キャンペーンコード 1 つと、その報酬のコインを提供します。引き換えはパッケージの交換で、1 人 1 回です。報酬は通貨パッケージのウォレットへ入ります。",
    },
    en: {
      label: "Serial Codes (demo data)",
      description:
        "Supplies the live demo's one campaign code and the coins it pays. The package's exchange redeems it, once per visitor, and the coins land in the currency package's wallet.",
    },
  },
  dependencies: liveDemoDependencies(
    serialCode.packageId,
    currency.packageId,
    "foundation-economy-currency-demo",
    "micro-shop-currency"
  ),
  domainTypes: [SerialCodeCampaign, SerialCodeRedemption],
  instances: [
    instance(SerialCodeCampaign, CAMPAIGN_CODE, {
      [serialCode.propertyId("SerialCodeCampaign", "enableCampaignCode")]: true,
      [serialCode.propertyId("SerialCodeCampaign", "acquireActions")]: [],
      coins: REWARD_COINS,
    }),
  ],
  masterDataResources: [
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static("SerialCodeStartOver"),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [StartOverRateModel],
    }),
  ],
  uiComponents: [
    defineUiComponent(SerialCodeRedemption, {
      items: [
        UiItem.templateLabel(
          "RuleLabel",
          `Type the campaign code ${CAMPAIGN_CODE} and redeem it for ${REWARD_COINS} coins. Each visitor can redeem a code once; Start over clears your redemption so you can try again. Codes are case sensitive, and a wrong one is refused.`,
          {},
          { name: "SerialCodeRedemption" }
        ),
      ],
    }),
  ],
});
