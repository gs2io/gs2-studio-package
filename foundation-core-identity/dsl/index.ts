import {
  Bind,
  Cond,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUserDataResource,
  instance,
  PT,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import usageNotes from "./USAGE.md?raw";

const APPLE_CONFIGURATION_PATH = "https://appleid.apple.com/.well-known/openid-configuration";

const TakeOverSetting = defineDomainType("TakeOverSetting", {
  properties: {
    type: PT.int32().masterData().required(),
    configurationPath: PT.string().masterData().required(),
    clientId: PT.string().masterData().required(),
    clientSecret: PT.string()
      .masterData()
      .requiredWhen(Cond.neq("configurationPath", APPLE_CONFIGURATION_PATH)),
    doneEndpointUrl: PT.string().masterData(),
    appleTeamId: PT.string().masterData(),
    appleKeyId: PT.string().masterData(),
    applePrivateKeyPem: PT.string().masterData(),
    hasTakeOver: PT.bool().userData(),
  },
  localizedDisplay: {
    ja: {
      label: "引き継ぎ設定",
      description: "アカウント引き継ぎに使用するOIDC接続情報と認証設定を登録します。",
    },
    en: {
      label: "Take-over setting",
      description:
        "Configures the OIDC connection and authentication settings used for account transfer.",
    },
  },
  localizedProperties: {
      id: jaEnId("引き継ぎ設定", "take-over setting"),
      type: jaEnField(
        "認証種別",
        "Authentication type",
        "引き継ぎに使用する認証方式の種別番号です。",
        "Numeric type of authentication used for account transfer."
      ),
      configurationPath: jaEnField(
        "OIDC設定URL",
        "OIDC configuration URL",
        "OpenID Connect設定ドキュメントのURLです。",
        "URL of the OpenID Connect configuration document."
      ),
      clientId: jaEnField(
        "クライアントID",
        "Client ID",
        "OIDCクライアントIDです。",
        "OIDC client identifier."
      ),
      clientSecret: jaEnField(
        "クライアントシークレット",
        "Client secret",
        "OIDC認証に使用するクライアントシークレットです。Appleでは使わないので空にします。GS2が秘密鍵から作ります。",
        "Client secret used for OIDC authentication. Leave it empty for Apple, whose secret GS2 makes from the private key."
      ),
      doneEndpointUrl: jaEnField(
        "完了後URL",
        "Completion URL",
        "ブラウザでのログイン完了後に遷移するURLです。空ならGS2の完了ページに遷移します。",
        "URL opened after a sign-in in the browser completes. While it is empty, GS2 opens its own completion page."
      ),
      appleTeamId: jaEnField(
        "Apple Team ID",
        "Apple Team ID",
        "Sign in with Appleで使用するTeam IDです。",
        "Apple Team ID used for Sign in with Apple."
      ),
      appleKeyId: jaEnField(
        "Apple Key ID",
        "Apple Key ID",
        "Sign in with Appleで使用するKey IDです。",
        "Apple Key ID used for Sign in with Apple."
      ),
      applePrivateKeyPem: jaEnField(
        "Apple秘密鍵",
        "Apple private key",
        "Sign in with Appleで使用するPEM形式の秘密鍵です。",
        "PEM private key used for Sign in with Apple."
      ),
      hasTakeOver: jaEnField(
        "引き継ぎデータあり",
        "Has take-over data",
        "プレイヤーに引き継ぎデータが登録されているかを示します。",
        "Whether take-over data is registered for the player."
      ),
    },
});

export const TRANSFER_CODE_TAKE_OVER_TYPE = 1024;

const TransferCode = defineDomainType("TransferCode", {
  properties: {
    userIdentifier: PT.string().userData().required(),
    registered: PT.bool().userData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "引き継ぎコード",
      description: "プレイヤーが登録した、IDとパスワードによる引き継ぎコードです。",
    },
    en: {
      label: "Transfer code",
      description: "The ID-and-password transfer code a player has registered.",
    },
  },
  localizedProperties: {
      id: jaEnId("引き継ぎコード", "transfer code"),
      userIdentifier: jaEnField(
        "引き継ぎ用ID",
        "Transfer ID",
        "引き継ぎコードとして登録した識別子です。パスワードは保存されないため表示できません。",
        "Identifier registered as the transfer code. The password is never stored, so it cannot be shown."
      ),
      registered: jaEnField(
        "登録済み",
        "Registered",
        "プレイヤーが引き継ぎコードを登録しているかを示します。",
        "Whether the player has registered a transfer code."
      ),
    },
});

const AccountNamespaceSetting = defineDomainType("AccountNamespaceSetting", {
  singleEntry: true,
  properties: {
    gracePeriodMinutes: PT.int32().masterData(),
    loginDuringGracePeriod: PT.enum("reject", "cancel").masterData(),
    cleanUserDataScope: PT.enum("account", "project", "projectExceptMoney").masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "アカウントの設定",
      description:
        "プレイヤーのアカウントの名前空間の設定です。削除の設定のどれか 1 つでも入れると、プレイヤーがアプリからアカウントの削除を申請できるようになります。すべて空なら申請を断ります。",
    },
    en: {
      label: "Account settings",
      description:
        "Settings of the player account namespace. Setting any of the deletion settings lets players request the deletion of their account from the app; while all of them are empty, GS2 refuses requests.",
    },
  },
  localizedProperties: {
      id: jaEnId("アカウントの設定", "account settings"),
      gracePeriodMinutes: jaEnField(
        "猶予期間（分）",
        "Grace period (minutes)",
        "申請してから削除されるまでの時間です。この間は申請を取り消せます。空なら 43200 分（30 日）で、最大 131400 分（約 3 か月）です。0 なら次の削除処理で消えます。これだけを入れても、削除の申請は受け付けられます。",
        "Time from the request until the account is deleted, during which the request can be cancelled. Empty means 43200 minutes (30 days); at most 131400 (about 3 months). 0 deletes it at the next deletion run. Setting it alone also makes GS2 accept deletion requests."
      ),
      loginDuringGracePeriod: jaEnField(
        "猶予期間中のログイン",
        "Sign-in during the grace period",
        "reject はログインを断り、cancel は申請を取り消してログインさせます。空なら reject です。これだけを入れても、削除の申請は受け付けられます。",
        "reject refuses the sign-in; cancel cancels the request and signs the player in. Empty means reject. Setting it alone also makes GS2 accept deletion requests."
      ),
      cleanUserDataScope: jaEnField(
        "削除するデータ",
        "Data to delete",
        "猶予期間が過ぎたときに消すユーザーデータです。account は GS2-Account のデータだけ、project はプロジェクトの全サービス、projectExceptMoney は課金通貨（GS2-Money・GS2-Money2）を除く全サービスです。空のまま他の設定を入れると account になります。この行の 3 つの設定がすべて空なら、削除の申請を断ります。",
        "User data deleted when the grace period ends: account deletes only GS2-Account's data, project every service of the project, projectExceptMoney every service but paid currency (GS2-Money and GS2-Money2). Left empty while another setting is set, it is account. While all three settings of this row are empty, GS2 refuses deletion requests."
      ),
    },
});

const TakeOverTypeModel = defineMasterDataResource({
  model: GS2.account.TakeOverTypeModel,
  mount: TakeOverSetting,
  bindings: {
      type: Bind.domainProperty(Source.direct(TakeOverSetting, "type")),
      openIdConnectSetting: {
        additionalReturnValues: Bind.static([]),
        additionalScopeValues: Bind.static([]),
        appleKeyId: Bind.domainProperty(Source.direct(TakeOverSetting, "appleKeyId")),
        applePrivateKeyPem: Bind.domainProperty(
          Source.direct(TakeOverSetting, "applePrivateKeyPem")
        ),
        appleTeamId: Bind.domainProperty(Source.direct(TakeOverSetting, "appleTeamId")),
        clientId: Bind.domainProperty(Source.direct(TakeOverSetting, "clientId")),
        clientSecret: Bind.domainProperty(Source.direct(TakeOverSetting, "clientSecret")),
        configurationPath: Bind.domainProperty(Source.direct(TakeOverSetting, "configurationPath")),
        doneEndpointUrl: Bind.domainProperty(Source.direct(TakeOverSetting, "doneEndpointUrl")),
      },
    },
});

export const foundationCoreIdentity = definePackage({
  id: "foundation-core-identity",
  version: "0.0.6",
  usageNotes,
  display: {
    ja: {
      label: "引き継ぎ設定",
      description:
        "プレイヤーのアカウント（GS2-Account のネームスペース）を用意します。どのゲームでもプレイヤーのログインに必要です。引き継ぎコード（IDとパスワード）を発行して、別の端末やブラウザへアカウントを引き継ぐこともできます。",
    },
    en: {
      label: "Account Transfer",
      description:
        "Sets up player accounts (the GS2-Account namespace) that every game needs to sign players in. It also issues transfer codes (an ID and a password) to take the account over on another device or browser.",
    },
  },
  domainTypes: [AccountNamespaceSetting, TakeOverSetting, TransferCode],
  instances: [
    instance(AccountNamespaceSetting, "accountnamespacesetting", {}),
    instance(TakeOverSetting, "apple", {
    type: 0,
    configurationPath: APPLE_CONFIGURATION_PATH,
    clientId: "dummy",
    appleTeamId: "dummy",
    appleKeyId: "dummy",
    applePrivateKeyPem: "dummy",
  }),
    instance(TakeOverSetting, "google", {
    type: 1,
    configurationPath: "https://accounts.google.com/.well-known/openid-configuration",
    clientId: "dummy",
    clientSecret: "dummy",
  }),
  ],
  masterDataResources: [
    defineMasterDataResource({
  model: GS2.account.Namespace,
  mount: AccountNamespaceSetting,
  bindings: {
        name: Bind.static("Account"),
        // Keep the issuing device's credentials valid after a transfer-code takeover.
        changePasswordIfTakeOver: Bind.static(false),
        ...Bind.nulls(
          "authenticationScript",
          "banScript",
          "createAccountScript",
          "createTakeOverScript",
          "doTakeOverScript",
          "unBanScript",
          "logSetting"
        ),
        transactionSettingV2: transactionSettingV2(),
        // With every member unset the deploy leaves the setting out and GS2 refuses deletion requests; with any member
        // set, GS2 fills the others with its defaults.
        accountDeletionSetting: {
          gracePeriodMinutes: Bind.domainProperty(Source.direct(AccountNamespaceSetting, "gracePeriodMinutes")),
          loginDuringGracePeriod: Bind.domainProperty(
            Source.direct(AccountNamespaceSetting, "loginDuringGracePeriod")
          ),
          cleanUserDataScope: Bind.domainProperty(Source.direct(AccountNamespaceSetting, "cleanUserDataScope")),
        },
      },
  children: [
    TakeOverTypeModel,
  ],
}),
  ],
  userDataResources: [
    defineUserDataResource({
  model: GS2.account.TakeOver,
  linkedMaster: TakeOverTypeModel,
  existenceProperty: "hasTakeOver",
  bindings: {
        type: Bind.skip(),
        userId: Bind.skip(),
        userIdentifier: Bind.skip(),
      },
}),
    defineUserDataResource({
  model: GS2.account.TakeOver,
  mount: TransferCode,
  existenceProperty: "registered",
  bindings: {
        type: Bind.domainProperty(Source.direct(TransferCode, "id")),
        userIdentifier: Bind.domainProperties([Source.direct(TransferCode, "userIdentifier")]),
        userId: Bind.skip(),
      },
}),
  ],
});
