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
  overlayInstance,
  PT,
  Source,
  transactionSettingV2,
  UiItem,
  UiSource,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../../dsl/jaEnField";
import { liveDemoDependencies } from "../../../dsl/liveDemoDependencies";

import referralSurface from "../../dsl/dependency-surface.json";

import currencySurface from "../../../foundation-economy-currency/dsl/dependency-surface.json";

const referral = dependencyPackage(referralSurface);

const currency = dependencyPackage(currencySurface);

// The referral looks referrers up in foundation-core-identity's GS2-Account namespace, the one the showroom signs in to,
// and sends its messages to foundation-liveops-inbox. The inbox demo supplies the inbox rows' Read press, and the
// currency demo the wallet the rewards land in; their stacks are shared with those demos.
const IDENTITY_PACKAGE_ID = "foundation-core-identity";

const INBOX_PACKAGE_ID = "foundation-liveops-inbox";

const INBOX_DEMO_PACKAGE_ID = "foundation-liveops-inbox-demo";

const CURRENCY_DEMO_PACKAGE_ID = "foundation-economy-currency-demo";

const CURRENCY_SHOP_PACKAGE_ID = "micro-shop-currency";

// Small enough that a visitor reaches it: the friend after the third is refused.
const MAX_REFERRALS = 3;

const REFEREE_COINS = 100;

const REFERRER_COINS = 50;

const WALLET_SLOT = 0;

// The package's GS2-Limit counter of a referrer's settled referrals (see its usage notes).
const REFERRALS_COUNTER = "referrals";

const Referral = defineOverlayDomainType("Referral", referral.overlay("Referral"), {
  properties: {
    refereeCoins: PT.int32().masterData().required(),
    referrerCoins: PT.int32().masterData().required(),
  },
  actionPropertyTransforms: prop => [
    {
      targetProperty: "refereeRewards",
      mode: "append",
      ...currency.transformCall("DepositFreeCurrency", {
        slot: { kind: "static", value: WALLET_SLOT },
        count: prop("refereeCoins"),
      }),
    },
    {
      targetProperty: "referrerRewards",
      mode: "append",
      ...currency.transformCall("DepositFreeCurrency", {
        slot: { kind: "static", value: WALLET_SLOT },
        count: prop("referrerCoins"),
      }),
    },
  ],
  localizedDisplay: {
    ja: {
      label: "友達紹介",
      description: "ライブデモの友達紹介です。紹介の上限を 3 人にし、2 人の報酬に無償のコインを付けます。",
    },
    en: {
      label: "Friend referral",
      description:
        "The live demo's friend referral: a limit of 3 referrals, and free coins as both sides' rewards.",
    },
  },
  localizedProperties: {
    refereeCoins: jaEnField(
      "紹介された人のコイン",
      "Referred player's coins",
      "紹介された人がメッセージを開いたときに受け取る無償のコインです。",
      "Free coins the referred player receives on opening their message.",
      { ja: "枚", en: "coins" }
    ),
    referrerCoins: jaEnField(
      "紹介した人のコイン",
      "Referrer's coins",
      "紹介した人がメッセージを開いたときに受け取る無償のコインです。",
      "Free coins the referrer receives on opening their message.",
      { ja: "枚", en: "coins" }
    ),
  },
});

// The milestone of the demo: a new player's first tutorial clear. Its exchange runs the package's SettleReferral, which
// settles the referral when the player was referred and has not settled, and gives nothing otherwise.
const Tutorial = defineDomainType("Tutorial", {
  singleEntry: true,
  localizedDisplay: {
    ja: {
      label: "チュートリアル",
      description: "紹介の節目にするチュートリアルのクリアです。クリアすると、紹介が成立していなければ成立させます。",
    },
    en: {
      label: "Tutorial",
      description:
        "The tutorial clear the referral settles on. Clearing it settles the player's referral when one is due.",
    },
  },
  localizedProperties: {
    id: jaEnId("チュートリアル", "tutorial"),
  },
});

const TutorialRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: Tutorial,
  bindings: { name: Bind.domainProperty(Source.direct(Tutorial, "id")) },
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: Tutorial,
        actionProgram: referral.transformProgram("SettleReferral", {}),
      }),
    ],
  },
});

// The press that clears the visitor's count of settled referrals, so a visitor at the limit can refer again. It deletes
// the package's GS2-Limit counter of the visitor; no press of a real game does. The page's referral code panel presses it
// and then reads the count again.
const ReferralLimit = defineDomainType("ReferralLimit", {
  singleEntry: true,
  localizedDisplay: {
    ja: {
      label: "紹介の上限",
      description: "見学者の紹介の人数を数え直す、デモだけの操作です。",
    },
    en: {
      label: "Referral limit",
      description: "The demo-only press that clears the visitor's count of settled referrals.",
    },
  },
  localizedProperties: {
    id: jaEnId("紹介の上限", "referral limit"),
  },
});

const ClearReferrals = defineActionTransform("ClearReferrals", {
  category: "acquire",
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Limit:DeleteCounterByUserId",
      resource: {
        kind: "external",
        sourcePackageId: referral.packageId,
        resourceKind: "masterData",
        resourceId: referral.resourceId("limit.LimitModel"),
      },
      parameterMappings: {
        namespaceName: OutputMap.resourceKey(),
        limitName: OutputMap.resourceKey(),
        counterName: OutputMap.static(REFERRALS_COUNTER),
        userId: OutputMap.placeholder("#{userId}"),
      },
    },
  ],
});

const StartOverRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: ReferralLimit,
  bindings: { name: Bind.domainProperty(Source.direct(ReferralLimit, "id")) },
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: ReferralLimit,
        actionProgram: ActionProgram.transform(() => ClearReferrals, []),
      }),
    ],
  },
});

export const microSocialReferralDemo = definePackage({
  id: "micro-social-referral-demo",
  version: "0.0.1",
  display: {
    ja: {
      label: "友達紹介（デモデータ）",
      description:
        "ライブデモ用に、紹介の上限 3 人とコインの報酬、紹介の節目にするチュートリアルのクリア、紹介の人数を数え直す操作を提供します。受信箱・コインは受信箱と通貨のデモから借ります。",
    },
    en: {
      label: "Friend Referral (demo data)",
      description:
        "Supplies the live demo's referral limit of 3 and coin rewards, the tutorial clear the referral settles on, and the press that clears the visitor's referral count. The inbox and the coins come from the inbox and currency demos.",
    },
  },
  dependencies: liveDemoDependencies(
    referral.packageId,
    IDENTITY_PACKAGE_ID,
    INBOX_PACKAGE_ID,
    INBOX_DEMO_PACKAGE_ID,
    currency.packageId,
    CURRENCY_DEMO_PACKAGE_ID,
    CURRENCY_SHOP_PACKAGE_ID
  ),
  domainTypes: [Referral, Tutorial, ReferralLimit],
  actionTransforms: [ClearReferrals],
  instances: [instance(Tutorial, "tutorial", {}), instance(ReferralLimit, "referrallimit", {})],
  overlayInstances: [
    overlayInstance(Referral, "referral", {
      overrides: {
        maxReferrals: MAX_REFERRALS,
        refereeMessage: `Thanks for joining through a friend's referral. Open this for ${REFEREE_COINS} coins.`,
        referrerMessage: `A friend you referred cleared the tutorial. Open this for ${REFERRER_COINS} coins.`,
        refereeCoins: REFEREE_COINS,
        referrerCoins: REFERRER_COINS,
      },
    }),
  ],
  delegatedActions: [
    {
      target: Tutorial,
      methodName: "Clear",
      action: {
        targetActionKey: "Gs2Exchange:RateModel.Exchange",
        targetResource: TutorialRateModel,
        parameterOverrides: [{ parameterName: "count", source: { kind: "static", value: 1 } }],
      },
    },
    {
      target: ReferralLimit,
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
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static("ReferralDemo"),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        // The settlement's counts and messages commit with the tutorial clear, as the package's usage notes ask.
        transactionSettingV2: transactionSettingV2(),
      },
      children: [TutorialRateModel, StartOverRateModel],
    }),
  ],
  uiComponents: [
    defineUiComponent(Referral, {
      items: [
        // The generated binder reads the coins back from the reward rate models. It does not read maxReferrals back (it
        // sits in a count up's maxValue), so the referral code panel reads the limit from GS2 itself.
        UiItem.templateLabel(
          "RuleLabel",
          "A referred player who clears the tutorial settles the referral: they get {refereeCoins} coins and the referrer gets {referrerCoins}, each in a message to open in the inbox. A referrer is paid for a limited number of referrals, shown below; after that, their code is refused.",
          { refereeCoins: UiSource.prop("refereeCoins"), referrerCoins: UiSource.prop("referrerCoins") },
          { name: "Referral" }
        ),
      ],
    }),
  ],
});
