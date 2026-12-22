import {
  ActionProgram,
  Arg,
  Bind,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  instance,
  OutputMap,
  PT,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import usageNotes from "./USAGE.md?raw";

// The exchange that redeems a code and the per-player redemption counters (GS2-Limit) share this name. It is not
// `SerialCode`, which a game may already give its own exchange of codes.
const REDEMPTION_NAMESPACE = "SerialCodeRedemption";
const REDEEM_RATE = "redeem";
const REDEMPTION_LIMIT = "redeemed";
// The exchange config entry that carries the code the player typed.
const CODE = "#{code}";

const SerialCodeCampaign = defineDomainType("SerialCodeCampaign", {
  properties: {
    enableCampaignCode: PT.bool().masterData(),
    acquireActions: PT.listOf(PT.acquireAction()).masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "コードキャンペーン",
      description: "キャンペーンコード方式を利用するかどうかを設定します。",
    },
    en: {
      label: "Code campaign",
      description: "Configures whether campaign-code redemption is enabled.",
    },
  },
  localizedProperties: {
    id: jaEnId("コードキャンペーン", "serial-code campaign"),
    enableCampaignCode: jaEnField(
      "共通キャンペーンコード",
      "Shared campaign code",
      "キャンペーン ID を全員共通のコードとして引き換えられるようにします。オフのキャンペーンの ID では報酬を受け取れず、発行したシリアルコードだけが報酬に引き換えられます。",
      "Lets every player redeem the campaign id as a code shared by all. The id of a campaign with this off pays no rewards; only the serial codes issued for it do."
    ),
    acquireActions: jaEnField(
      "報酬",
      "Rewards",
      "このキャンペーンのコードを引き換えたプレイヤーに渡す入手アクションです。発行したシリアルコードも、キャンペーン ID の共通コードも、同じ報酬を受け取ります。",
      "Acquire actions given to a player who redeems a code of this campaign, an issued serial code or the shared campaign id alike."
    ),
  },
});

const CampaignModel = defineMasterDataResource({
  model: GS2.serialKey.CampaignModel,
  mount: SerialCodeCampaign,
  bindings: {
      name: Bind.domainProperty(Source.direct(SerialCodeCampaign, "id")),
      metadata: Bind.static(""),
      enableCampaignCode: Bind.domainProperty(
        Source.direct(SerialCodeCampaign, "enableCampaignCode")
      ),
    },
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: SerialCodeCampaign,
        actionProgram: ActionProgram.domainProperty(
          Source.parent(Source.direct(SerialCodeCampaign, "acquireActions"))
        ),
      }),
    ],
  },
});

const SerialCodeRedemption = defineDomainType("SerialCodeRedemption", {
  singleEntry: true,
  localizedDisplay: {
    ja: {
      label: "コードの引き換え",
      description:
        "プレイヤーが入力したコードを引き換えて、そのキャンペーンの報酬を渡します。パッケージが同梱する 1 行だけで、引き換えの操作もこの行にあります。",
    },
    en: {
      label: "Code redemption",
      description:
        "Redeems a code a player types for the rewards of its campaign. The package ships this single row, which also holds the redeem operation.",
    },
  },
  localizedProperties: {
    id: jaEnId("コードの引き換え", "code redemption"),
  },
});

// Counts each code once per player. The counter is named by the code, so a code that cannot be a counter name (more than
// letters, digits, `-`, `_` and `.`) is refused by GS2-Limit.
const RedemptionLimitModel = defineMasterDataResource({
  model: GS2.limit.LimitModel,
  bindings: {
    name: Bind.static(REDEMPTION_LIMIT),
    metadata: Bind.static(""),
    resetType: Bind.static("notReset"),
  },
});

// The only rate model of the redemption exchange. Its name and actions hold no code and no campaign: the code arrives in
// the exchange config, and GS2-SerialKey finds the campaign and its rewards from it. Using the code and acquiring its
// campaign's rewards share one transaction, which GS2 requires of the reward.
const RedeemRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: SerialCodeRedemption,
  bindings: {
    name: Bind.static(REDEEM_RATE),
    timingType: Bind.static("immediate"),
  },
  arrayChildren: {
    consumeActions: [
      defineMasterDataResource({
        model: GS2.transaction.ConsumeAction,
        mount: SerialCodeRedemption,
        actionProgram: ActionProgram.transform(() => CountSerialCodeRedemptionTransform, [
          Arg.placeholder("code", CODE),
        ]),
      }),
      defineMasterDataResource({
        model: GS2.transaction.ConsumeAction,
        mount: SerialCodeRedemption,
        actionProgram: ActionProgram.transform(() => UseSerialCodeTransform, [
          Arg.placeholder("code", CODE),
        ]),
      }),
    ],
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: SerialCodeRedemption,
        actionProgram: ActionProgram.transform(() => AcquireCampaignRewardTransform, [
          Arg.placeholder("code", CODE),
        ]),
      }),
    ],
  },
});

const UseSerialCodeTransform = defineActionTransform("UseSerialCode", {
  category: "consume",
  parameters: {
    code: { type: PT.string() },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2SerialKey:UseByUserId",
    resource: () => CampaignModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      code: OutputMap.parameter("code"),
    },
  },
  ],
});

const VerifySerialCodeActiveTransform = defineActionTransform("VerifySerialCodeActive", {
  category: "verify",
  parameters: {
    campaign: { type: PT.ref(SerialCodeCampaign) },
    code: { type: PT.string() },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2SerialKey:VerifyCodeByUserId",
    resource: () => CampaignModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      code: OutputMap.parameter("code"),
      campaignModelName: OutputMap.parameter("campaign"),
      verifyType: OutputMap.static("active"),
    },
  },
  ],
});

// Gives the rewards of the campaign of `code`. GS2 refuses it unless the same transaction uses the same code for the same
// player, its count is 1, and the campaign id given as a code has enableCampaignCode on.
const AcquireCampaignRewardTransform = defineActionTransform("AcquireCampaignReward", {
  category: "acquire",
  parameters: {
    code: { type: PT.string() },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2SerialKey:AcquireCampaignRewardByUserId",
    resource: () => CampaignModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      code: OutputMap.parameter("code"),
    },
  },
  ],
});

// Counts the player's redemption of `code`, refused once it has been counted. A campaign id redeemed as a shared code is
// not used up by GS2-SerialKey, so this is what keeps it to one redemption per player; a game's own redeem rate model
// counts with it too, so the package's exchange and the game's share one count.
const CountSerialCodeRedemptionTransform = defineActionTransform("CountSerialCodeRedemption", {
  category: "consume",
  parameters: {
    code: { type: PT.string() },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Limit:CountUpByUserId",
    resource: () => RedemptionLimitModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      limitName: OutputMap.static(REDEMPTION_LIMIT),
      counterName: OutputMap.parameter("code"),
      userId: OutputMap.placeholder("#{userId}"),
      countUpValue: OutputMap.static(1),
      maxValue: OutputMap.static(1),
    },
  },
  ],
});

// Lets the player redeem `code` again through the package's exchange.
const ClearSerialCodeRedemptionTransform = defineActionTransform("ClearSerialCodeRedemption", {
  category: "acquire",
  parameters: {
    code: { type: PT.string() },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Limit:DeleteCounterByUserId",
    resource: () => RedemptionLimitModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      limitName: OutputMap.static(REDEMPTION_LIMIT),
      counterName: OutputMap.parameter("code"),
      userId: OutputMap.placeholder("#{userId}"),
    },
  },
  ],
});

const RevertSerialCodeUseTransform = defineActionTransform("RevertSerialCodeUse", {
  category: "acquire",
  parameters: {
    code: { type: PT.string() },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2SerialKey:RevertUseByUserId",
    resource: () => CampaignModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      code: OutputMap.parameter("code"),
    },
  },
  ],
});

export const microLiveopsSerialCode = definePackage({
  id: "micro-liveops-serial-code",
  version: "0.0.3",
  usageNotes,
  display: {
    ja: {
      label: "シリアルコード",
      description: "配布したシリアルコードを引き換えて、そのキャンペーンの報酬を渡します。コードはキャンペーン単位でまとめます。",
    },
    en: {
      label: "Serial Codes",
      description: "Redeems serial codes you hand out for the rewards of their campaign, organized into campaigns.",
    },
  },
  domainTypes: [SerialCodeCampaign, SerialCodeRedemption],
  instances: [instance(SerialCodeRedemption, "serialcoderedemption", {})],
  // The caller passes the code as the exchange config entry `code`.
  delegatedActions: [
    {
      target: SerialCodeRedemption,
      methodName: "Redeem",
      action: {
        targetActionKey: "Gs2Exchange:RateModel.Exchange",
        targetResource: RedeemRateModel,
        parameterOverrides: [{ parameterName: "count", source: { kind: "static", value: 1 } }],
      },
    },
  ],
  masterDataResources: [
    defineMasterDataResource({
  model: GS2.serialKey.Namespace,
  bindings: {
        name: Bind.static("SerialCode"),
        logSetting: Bind.null(),
        transactionSettingV2: transactionSettingV2(),
      },
  children: [
    CampaignModel,
  ],
}),
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static(REDEMPTION_NAMESPACE),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [RedeemRateModel],
    }),
    defineMasterDataResource({
      model: GS2.limit.Namespace,
      bindings: {
        name: Bind.static(REDEMPTION_NAMESPACE),
        ...Bind.nulls("countUpScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [RedemptionLimitModel],
    }),
  ],
  actionTransforms: [
    UseSerialCodeTransform,
    VerifySerialCodeActiveTransform,
    RevertSerialCodeUseTransform,
    AcquireCampaignRewardTransform,
    CountSerialCodeRedemptionTransform,
    ClearSerialCodeRedemptionTransform,
  ],
});
