import {
  ActionProgram,
  Arg,
  Bind,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUserDataResource,
  dependencyPackage,
  instance,
  luaScript,
  OutputMap,
  PT,
  scriptGrn,
  scriptSetting,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import inboxSurface from "../../foundation-liveops-inbox/dsl/dependency-surface.json";

import enterReferralCodeLua from "./scripts/enter-referral-code.lua?raw";
import referralLua from "./scripts/referral.lua?raw";
import settleReferralLua from "./scripts/settle-referral.lua?raw";
import usageNotes from "./USAGE.md?raw";

const inbox = dependencyPackage(inboxSurface);

// The code entry exchange, the record of who referred a player (GS2-Experience), the settlement counters (GS2-Limit),
// the settled pairs (GS2-Friend) and the code entry mutex (GS2-Lock) share this name.
const NAMESPACE = "Referral";
// Holds the rewards as rate models a client cannot exchange; only the settlement script reads them.
const REWARD_NAMESPACE = "ReferralReward";
const SCRIPT_NAMESPACE = "ReferralScript";
const ENTER_SCRIPT = "EnterReferralCode";
const SETTLE_SCRIPT = "SettleReferral";
const REFUSE_SCRIPT = "RefuseReferralFriendChange";
const ENTER_RATE = "enter";
const REFEREE_RATE = "referee";
const REFERRER_RATE = "referrer";
const REFERRED_BY = "referredBy";
const LIMIT = "referral";
// foundation-core-identity's GS2-Account namespace, where the code entry script looks the referrer up.
const ACCOUNT_NAMESPACE = "Account";
// Another code entry of the same player is refused while the mutex lasts; the script does not release it, because the
// exchange records the referrer only after the script returns.
const ENTER_LOCK_SECONDS = 10;

// The scripts take the names the package deploys from these constants, so the two cannot drift apart.
function script(body: string): string {
  return luaScript({
    constants: {
      NAMESPACE,
      REWARD_NAMESPACE,
      ACCOUNT_NAMESPACE,
      ENTER_RATE,
      REFEREE_RATE,
      REFERRER_RATE,
      REFERRED_BY,
      ENTER_LOCK_SECONDS,
    },
    libs: [referralLua],
    body,
  });
}

const Referral = defineDomainType("Referral", {
  singleEntry: true,
  properties: {
    maxReferrals: PT.int32().masterData().required(),
    rewardExpireDays: PT.int32().masterData().required(),
    refereeMessage: PT.string().masterData().required(),
    refereeRewards: PT.listOf(PT.acquireAction()).masterData().required(),
    referrerMessage: PT.string().masterData().required(),
    referrerRewards: PT.listOf(PT.acquireAction()).masterData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "友達紹介",
      description:
        "友達紹介の上限と報酬を設定します。パッケージが同梱する 1 行だけで、プレイヤーが紹介コードを入れる操作もこの行にあります。",
    },
    en: {
      label: "Friend referral",
      description:
        "Sets the limit and the rewards of friend referrals. The package ships this single row, which also holds the operation a player enters a referral code with.",
    },
  },
  localizedProperties: {
    id: jaEnId("友達紹介", "friend referral"),
    maxReferrals: jaEnField(
      "紹介の上限",
      "Referral limit",
      "1 人のプレイヤーの紹介で成立できる人数です。上限に達した人のコードは、入力を断ります。1 以上にします。999 を超えて成立した分は、報酬は届きますが、紹介が成立した相手の一覧に入りません。",
      "How many referrals of one player can settle. A code of a player at the limit is refused. Set 1 or more. A referral settled beyond 999 is paid but is not listed among the settled referrals.",
      { ja: "人", en: "players" }
    ),
    rewardExpireDays: jaEnField(
      "報酬の受け取り期限",
      "Reward expiry",
      "成立したときに届く報酬のメッセージを、受信箱で受け取れる日数です。1 から 365 までにします。",
      "Days the reward messages of a settlement can be received in the inbox. Set 1 to 365.",
      { ja: "日", en: "days" }
    ),
    refereeMessage: jaEnField(
      "紹介された人へのメッセージ",
      "Message to the referred player",
      "成立したときに、紹介された人の受信箱に届くメッセージの内容です。空にはできません。",
      "Content of the message the referred player receives on settlement. It cannot be empty."
    ),
    refereeRewards: jaEnField(
      "紹介された人の報酬",
      "Referred player's rewards",
      "紹介された人がメッセージを開いたときに渡す入手アクションです。",
      "Acquire actions given when the referred player opens their message."
    ),
    referrerMessage: jaEnField(
      "紹介した人へのメッセージ",
      "Message to the referrer",
      "成立したときに、紹介した人の受信箱に届くメッセージの内容です。空にはできません。",
      "Content of the message the referrer receives on settlement. It cannot be empty."
    ),
    referrerRewards: jaEnField(
      "紹介した人の報酬",
      "Referrer's rewards",
      "紹介した人がメッセージを開いたときに渡す入手アクションです。",
      "Acquire actions given when the referrer opens their message."
    ),
  },
});

const ReferredBy = defineDomainType("ReferredBy", {
  properties: {
    recorded: PT.int64().userData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "紹介してくれた人",
      description:
        "プレイヤーが入れた紹介コードの持ち主です。1 行の id がその人のユーザー ID で、コードを入れていなければ行はありません。",
    },
    en: {
      label: "Referred by",
      description:
        "The owner of the referral code the player entered. The row's id is their user ID; there is no row before a code is entered.",
    },
  },
  localizedProperties: {
    id: jaEnId("紹介してくれた人", "referrer"),
    recorded: jaEnField(
      "記録済み",
      "Recorded",
      "紹介の記録があれば 1 です。0 の行は紹介の記録ではありません。",
      "1 on a recorded referral. A row with 0 is not one."
    ),
  },
});

const ReferralFriend = defineDomainType("ReferralFriend", {
  properties: {
    settled: PT.bool().userData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "紹介が成立した相手",
      description:
        "紹介が成立した相手です。1 行の id が相手のユーザー ID です。自分が紹介した人のほかに、自分を紹介してくれた人も入ります。",
    },
    en: {
      label: "Settled referral",
      description:
        "A player the player has a settled referral with. The row's id is their user ID. Besides the players they referred, the one who referred them is a row too.",
    },
  },
  localizedProperties: {
    id: jaEnId("相手のプレイヤー", "other player"),
    settled: jaEnField(
      "成立済み",
      "Settled",
      "このプレイヤーとの紹介が成立しているかを示します。",
      "Whether a referral with this player has settled."
    ),
  },
});

const ReferredByModel = defineMasterDataResource({
  model: GS2.experience.ExperienceModel,
  bindings: {
    name: Bind.static(REFERRED_BY),
    metadata: Bind.static(""),
    // One status per referral, whose propertyId is the referrer's user ID and whose experience is 1; ranks are unused.
    defaultExperience: Bind.static(0),
    defaultRankCap: Bind.static(2),
    maxRankCap: Bind.static(2),
    rankThreshold: {
      metadata: Bind.static(""),
      values: Bind.static([1000000000, 2000000000]),
    },
  },
});

const ReferralLimitModel = defineMasterDataResource({
  model: GS2.limit.LimitModel,
  bindings: {
    name: Bind.static(LIMIT),
    metadata: Bind.static(""),
    resetType: Bind.static("notReset"),
  },
});

const SettleScript = defineMasterDataResource({
  model: GS2.script.Script,
  bindings: {
    name: Bind.static(SETTLE_SCRIPT),
    description: Bind.static("Settles the referral of the player whose transaction runs it, when one is due."),
    script: Bind.static(script(settleReferralLua)),
    // User IDs and messages go back to GS2 as read; none may turn into a number.
    disableStringNumberToNumber: Bind.static(true),
  },
});

// The referral code is the referrer's user ID, sent in the exchange config `referrer`. The code entry script checks it
// before GS2 records it as the propertyId of a status no client can write.
const EnterRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: Referral,
  bindings: {
    name: Bind.static(ENTER_RATE),
    timingType: Bind.static("immediate"),
  },
  arrayChildren: {
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: Referral,
        resourceLink: () => ReferredByModel,
        actionProgram: ActionProgram.concrete("Gs2Experience:AddExperienceByUserId", {
          namespaceName: Bind.resourceKey(),
          userId: Bind.placeholder("#{userId}"),
          experienceName: Bind.resourceKey(),
          propertyId: Bind.placeholder("#{referrer}"),
          experienceValue: Bind.static(1),
          truncateExperienceWhenRankUp: Bind.static(false),
        }),
      }),
    ],
  },
});

// What a settlement does for one side, read by the settlement script: count the side's counter up, which GS2 refuses
// past maxValue, then send the side's message, its first acquire action, with the rest as the acquire actions GS2 runs
// when the player opens it. The script does this for the side's player; nothing exchanges the rate model.
// The rewards are the property itself, not an argument of the inbox's SendMessageWithReward: before GS2 Studio 2026.12.28
// a transform argument took the property's own value, without the actions an overlay appends to it.
// `limit` is the counter's maxValue: a number, or the Referral property that holds it.
function rewardRateModel(
  name: string,
  counterName: string,
  limit: number | "maxReferrals",
  message: "refereeMessage" | "referrerMessage",
  rewards: "refereeRewards" | "referrerRewards"
) {
  return defineMasterDataResource({
    model: GS2.exchange.RateModel,
    mount: Referral,
    bindings: {
      name: Bind.static(name),
      timingType: Bind.static("immediate"),
    },
    arrayChildren: {
      consumeActions: [
        defineMasterDataResource({
          model: GS2.transaction.ConsumeAction,
          mount: Referral,
          resourceLink: () => ReferralLimitModel,
          actionProgram: ActionProgram.concrete("Gs2Limit:CountUpByUserId", {
            namespaceName: Bind.resourceKey(),
            limitName: Bind.resourceKey(),
            counterName: Bind.static(counterName),
            userId: Bind.placeholder("#{userId}"),
            countUpValue: Bind.static(1),
            maxValue:
              typeof limit === "number"
                ? Bind.static(limit)
                : Bind.domainProperty(Source.parent(Source.direct(Referral, limit))),
          }),
        }),
      ],
      acquireActions: [
        defineMasterDataResource({
          model: GS2.transaction.AcquireAction,
          mount: Referral,
          actionProgram: ActionProgram.transform(inbox.packageId, inbox.transformId("SendMessage"), [
            Arg.domainProperty("metadata", Source.parent(Source.direct(Referral, message))),
            Arg.domainProperty("expireDays", Source.parent(Source.direct(Referral, "rewardExpireDays"))),
          ]),
        }),
        defineMasterDataResource({
          model: GS2.transaction.AcquireAction,
          mount: Referral,
          actionProgram: ActionProgram.domainProperty(Source.parent(Source.direct(Referral, rewards))),
        }),
      ],
    },
  });
}

// Goes into the acquire actions of the game's milestone. It gives nothing, and succeeds, unless the player was referred
// and is not settled yet; a referrer at the limit goes without, and the player is paid all the same. A client cannot
// call GS2-Script, so only a transaction GS2 issues from master data runs it.
const SettleReferralTransform = defineActionTransform("SettleReferral", {
  category: "acquire",
  parameters: {},
  outputs: [
    {
      kind: "direct",
      actionName: "Gs2Script:InvokeScript",
      resource: () => SettleScript,
      parameterMappings: {
        scriptId: OutputMap.static(scriptGrn(SCRIPT_NAMESPACE, SETTLE_SCRIPT)),
        userId: OutputMap.placeholder("#{userId}"),
        // The script sees only its args; GS2 puts the transaction's player in place of #{userId}.
        args: OutputMap.placeholder('{"userId":"#{userId}"}'),
      },
    },
  ],
});

export const microSocialReferral = definePackage({
  id: "micro-social-referral",
  version: "0.0.5",
  usageNotes,
  display: {
    ja: {
      label: "友達紹介",
      description:
        "プレイヤーが友達の紹介コードを入れ、紹介された人がゲームの決めた節目に着いたら、2 人に報酬のメッセージを送ります。",
    },
    en: {
      label: "Friend Referral",
      description:
        "Lets a player enter a friend's referral code, and sends both a reward message once the referred player reaches a milestone the game picks.",
    },
  },
  dependencies: {
    "foundation-core-identity": "github:gs2io/gs2-studio-package",
    "foundation-liveops-inbox": "github:gs2io/gs2-studio-package",
  },
  domainTypes: [Referral, ReferredBy, ReferralFriend],
  instances: [
    instance(Referral, "referral", {
      maxReferrals: 10,
      rewardExpireDays: 30,
      refereeMessage: "Thank you for joining through a friend's referral.",
      refereeRewards: [],
      referrerMessage: "A friend you referred has reached the goal.",
      referrerRewards: [],
    }),
  ],
  // The caller passes the code as the exchange config entry `referrer`.
  delegatedActions: [
    {
      target: Referral,
      methodName: "Enter",
      action: {
        targetActionKey: "Gs2Exchange:RateModel.Exchange",
        targetResource: EnterRateModel,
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
            name: Bind.static(ENTER_SCRIPT),
            description: Bind.static("Checks a referral code before the exchange records it."),
            script: Bind.static(script(enterReferralCodeLua)),
            disableStringNumberToNumber: Bind.static(true),
          },
        }),
        SettleScript,
        defineMasterDataResource({
          model: GS2.script.Script,
          bindings: {
            name: Bind.static(REFUSE_SCRIPT),
            description: Bind.static("Refuses a client's change to the settled referrals, which only a settlement makes."),
            script: Bind.static("result = { permit = false }\n"),
          },
        }),
      ],
    }),
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static(NAMESPACE),
        exchangeScript: scriptSetting({ triggerScriptId: scriptGrn(SCRIPT_NAMESPACE, ENTER_SCRIPT) }),
        ...Bind.nulls("acquireAwaitScript", "incrementalExchangeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      locked: {
        exchangeScript: {
          ja: "自分のコードや存在しないコードなど、無効な紹介コードを断るスクリプトを呼ぶため",
          en: "It calls the script that refuses an invalid referral code, such as the player's own or one that does not exist",
        },
      },
      children: [EnterRateModel],
    }),
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static(REWARD_NAMESPACE),
        // GS2 refuses a client's exchange here, so a rate model is only read.
        enableDirectExchange: Bind.static(false),
        ...Bind.nulls("exchangeScript", "acquireAwaitScript", "incrementalExchangeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      locked: {
        enableDirectExchange: {
          ja: "有効にすると、紹介していないプレイヤーも報酬を直接受け取れるため",
          en: "When enabled, a player who referred nobody can take the rewards directly",
        },
      },
      children: [
        rewardRateModel(REFEREE_RATE, "settled", 1, "refereeMessage", "refereeRewards"),
        rewardRateModel(REFERRER_RATE, "referrals", "maxReferrals", "referrerMessage", "referrerRewards"),
      ],
    }),
    defineMasterDataResource({
      model: GS2.experience.Namespace,
      bindings: {
        name: Bind.static(NAMESPACE),
        ...Bind.nulls(
          "rankCapScriptId",
          "changeExperienceScript",
          "changeRankScript",
          "changeRankCapScript",
          "overflowExperienceScript",
          "logSetting"
        ),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [ReferredByModel],
    }),
    defineMasterDataResource({
      model: GS2.limit.Namespace,
      bindings: {
        name: Bind.static(NAMESPACE),
        ...Bind.nulls("countUpScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [ReferralLimitModel],
    }),
    defineMasterDataResource({
      model: GS2.friend.Namespace,
      bindings: {
        name: Bind.static(NAMESPACE),
        // A settlement makes the two players friends here. GS2 then notifies the referrer, whose SDK drops its copy of the
        // list, so the count on screen follows a settlement another player causes. GS2 runs acceptRequestScript for that
        // addition too, so it stays unset: with every request refused, a client has none to accept.
        sendRequestScript: scriptSetting({ triggerScriptId: scriptGrn(SCRIPT_NAMESPACE, REFUSE_SCRIPT) }),
        deleteFriendScript: scriptSetting({ triggerScriptId: scriptGrn(SCRIPT_NAMESPACE, REFUSE_SCRIPT) }),
        acceptRequestNotification: {
          enable: Bind.static("Enabled"),
          enableTransferMobileNotification: Bind.static(false),
          gatewayNamespaceId: Bind.static("grn:gs2:{region}:{ownerId}:gateway:default"),
          sound: Bind.static(""),
        },
        ...Bind.nulls(
          "logSetting",
          "followScript",
          "unfollowScript",
          "cancelRequestScript",
          "acceptRequestScript",
          "rejectRequestScript",
          "updateProfileScript",
          "followNotification",
          "receiveRequestNotification",
          "cancelRequestNotification",
          "rejectRequestNotification",
          "deleteFriendNotification"
        ),
        transactionSettingV2: transactionSettingV2(),
      },
      locked: {
        sendRequestScript: {
          ja: "プレイヤーが自分で相手を増やし、紹介の人数を増やして見せることを防ぐスクリプトを呼ぶため",
          en: "It calls the script that keeps a player from adding others to raise the number of their referrals",
        },
        deleteFriendScript: {
          ja: "成立した紹介をプレイヤーが消すことを防ぐスクリプトを呼ぶため",
          en: "It calls the script that keeps a player from removing a settled referral",
        },
        acceptRequestScript: {
          ja: "紹介の成立を記録するときにも実行され、断ると記録できなくなるため",
          en: "It also runs when a settlement is recorded, and refusing there loses the record",
        },
        "acceptRequestNotification.enable": {
          ja: "紹介が成立しても、紹介した人の画面の人数が変わらなくなるため",
          en: "When it is off, the number on the referrer's screen does not follow a settlement",
        },
      },
    }),
    defineMasterDataResource({
      model: GS2.lock.Namespace,
      bindings: {
        name: Bind.static(NAMESPACE),
        logSetting: Bind.null(),
      },
    }),
  ],
  userDataResources: [
    defineUserDataResource({
      model: GS2.experience.Status,
      mount: ReferredBy,
      linkedMaster: ReferredByModel,
      bindings: {
        propertyId: Bind.domainProperty(Source.direct(ReferredBy, "id")),
        experienceValue: Bind.domainProperties([Source.direct(ReferredBy, "recorded")]),
        experienceName: Bind.skip(),
        nextRankUpExperienceValue: Bind.skip(),
        rankCapValue: Bind.skip(),
        rankValue: Bind.skip(),
        statusId: Bind.skip(),
        userId: Bind.skip(),
      },
    }),
    defineUserDataResource({
      model: GS2.friend.FriendUser,
      mount: ReferralFriend,
      // A handler keyed to a player without a settled referral loads with settled false instead of failing on NotFound.
      existenceProperty: "settled",
      bindings: {
        userId: Bind.domainProperty(Source.direct(ReferralFriend, "id")),
        friendProfile: Bind.skip(),
        publicProfile: Bind.skip(),
        withProfile: Bind.static(false),
      },
    }),
  ],
  actionTransforms: [SettleReferralTransform],
});
