import {
  Bind,
  Cond,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUiComponent,
  defineUserDataResource,
  dependencyPackage,
  PT,
  Source,
  transactionSettingV2,
  UiItem,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import scheduleSurface from "../../foundation-economy-schedule/dsl/dependency-surface.json";

import usageNotes from "./USAGE.md?raw";

const schedule = dependencyPackage(scheduleSurface);

const Schedule = schedule.type("Schedule");

const AgreementVersion = defineDomainType("AgreementVersion", {
  properties: {
    required: PT.enum("required", "optional").masterData().required(),
    currentMajor: PT.int32().masterData().required(),
    currentMinor: PT.int32().masterData().required(),
    currentMicro: PT.int32().masterData().required(),
    status: PT.enum("accept", "reject").userData(),
    exists: PT.bool().userData().required(),
    warningMajor: PT.int32().masterData().required(),
    warningMinor: PT.int32().masterData().required(),
    warningMicro: PT.int32().masterData().required(),
    errorMajor: PT.int32().masterData().required(),
    errorMinor: PT.int32().masterData().required(),
    errorMicro: PT.int32().masterData().required(),
    acceptedMajor: PT.int32().userData().required(),
    acceptedMinor: PT.int32().userData().required(),
    acceptedMicro: PT.int32().userData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "規約バージョン",
      description: "利用規約やプライバシーポリシーの公開バージョンを管理します。",
    },
    en: {
      label: "Agreement version",
      description:
        "Manages published versions of agreements such as terms of service and privacy policies.",
    },
  },
  localizedProperties: {
      id: jaEnId("規約バージョン", "agreement version"),
      required: jaEnField(
        "同意要否",
        "Approval requirement",
        "この規約への同意を必須にするかを設定します。任意にすると拒否もできますが、同意も拒否もしていないプレイヤーはバージョン確認でエラーになります。",
        "Whether approval of this agreement is required. An optional one can also be rejected, but a player who has neither accepted nor rejected it fails the version check."
      ),
      currentMajor: jaEnField(
        "公開メジャーバージョン",
        "Current major version",
        "現在公開している規約のメジャーバージョンです。",
        "Major component of the currently published agreement version."
      ),
      currentMinor: jaEnField(
        "公開マイナーバージョン",
        "Current minor version",
        "現在公開している規約のマイナーバージョンです。",
        "Minor component of the currently published agreement version."
      ),
      currentMicro: jaEnField(
        "公開マイクロバージョン",
        "Current micro version",
        "現在公開している規約のマイクロバージョンです。",
        "Micro component of the currently published agreement version."
      ),
      status: jaEnField(
        "同意状態",
        "Approval status",
        "プレイヤーが規約へ同意または拒否した状態です。",
        "Whether the player accepted or rejected the agreement."
      ),
      exists: jaEnField(
        "同意記録あり",
        "Has approval record",
        "プレイヤーの規約同意記録が存在するかを示します。",
        "Whether an agreement approval record exists for the player."
      ),
      warningMajor: jaEnField(
        "警告メジャーバージョン",
        "Warning major version",
        "このバージョン以下に同意しているとき警告になるバージョンのメジャー値です。",
        "Major component of the version at or below which an acceptance triggers a warning."
      ),
      warningMinor: jaEnField(
        "警告マイナーバージョン",
        "Warning minor version",
        "このバージョン以下に同意しているとき警告になるバージョンのマイナー値です。",
        "Minor component of the version at or below which an acceptance triggers a warning."
      ),
      warningMicro: jaEnField(
        "警告マイクロバージョン",
        "Warning micro version",
        "このバージョン以下に同意しているとき警告になるバージョンのマイクロ値です。",
        "Micro component of the version at or below which an acceptance triggers a warning."
      ),
      errorMajor: jaEnField(
        "拒否メジャーバージョン",
        "Error major version",
        "このバージョン以下に同意しているとき利用を拒否するバージョンのメジャー値です。",
        "Major component of the version at or below which an acceptance blocks use."
      ),
      errorMinor: jaEnField(
        "拒否マイナーバージョン",
        "Error minor version",
        "このバージョン以下に同意しているとき利用を拒否するバージョンのマイナー値です。",
        "Minor component of the version at or below which an acceptance blocks use."
      ),
      errorMicro: jaEnField(
        "拒否マイクロバージョン",
        "Error micro version",
        "このバージョン以下に同意しているとき利用を拒否するバージョンのマイクロ値です。",
        "Micro component of the version at or below which an acceptance blocks use."
      ),
      acceptedMajor: jaEnField(
        "同意済みメジャーバージョン",
        "Accepted major version",
        "プレイヤーが同意した規約バージョンのメジャー値です。",
        "Major component of the agreement version accepted by the player."
      ),
      acceptedMinor: jaEnField(
        "同意済みマイナーバージョン",
        "Accepted minor version",
        "プレイヤーが同意した規約バージョンのマイナー値です。",
        "Minor component of the agreement version accepted by the player."
      ),
      acceptedMicro: jaEnField(
        "同意済みマイクロバージョン",
        "Accepted micro version",
        "プレイヤーが同意した規約バージョンのマイクロ値です。",
        "Micro component of the agreement version accepted by the player."
      ),
    },
});

const EmbeddedVersion = defineDomainType("EmbeddedVersion", {
  properties: {
    warningMajor: PT.int32().masterData().required(),
    warningMinor: PT.int32().masterData().required(),
    warningMicro: PT.int32().masterData().required(),
    errorMajor: PT.int32().masterData().required(),
    errorMinor: PT.int32().masterData().required(),
    errorMicro: PT.int32().masterData().required(),
    needSignature: PT.bool().masterData().required(),
    signatureKeyId: PT.string().masterData().requiredWhen(Cond.eq("needSignature", true)),
  },
  localizedDisplay: {
    ja: {
      label: "申告バージョン",
      description:
        "アプリやアセットのように、クライアントが自分のバージョンを申告して確認を受けるものです。警告と利用拒否になるバージョンを設定します。",
    },
    en: {
      label: "Reported version",
      description:
        "Something the client reports its own version of, such as the app or its assets, and the versions at or below which that version warns or is refused.",
    },
  },
  localizedProperties: {
      id: jaEnId("申告バージョン", "reported version"),
      warningMajor: jaEnField(
        "警告メジャーバージョン",
        "Warning major version",
        "申告されたバージョンがこれ以下のとき更新を促す警告になるバージョンのメジャー値です。",
        "Major component of the version at or below which a reported version triggers an update warning."
      ),
      warningMinor: jaEnField(
        "警告マイナーバージョン",
        "Warning minor version",
        "申告されたバージョンがこれ以下のとき更新を促す警告になるバージョンのマイナー値です。",
        "Minor component of the version at or below which a reported version triggers an update warning."
      ),
      warningMicro: jaEnField(
        "警告マイクロバージョン",
        "Warning micro version",
        "申告されたバージョンがこれ以下のとき更新を促す警告になるバージョンのマイクロ値です。",
        "Micro component of the version at or below which a reported version triggers an update warning."
      ),
      errorMajor: jaEnField(
        "必須更新メジャーバージョン",
        "Required major version",
        "申告されたバージョンがこれ以下のとき利用を拒否するバージョンのメジャー値です。",
        "Major component of the version at or below which a reported version is refused."
      ),
      errorMinor: jaEnField(
        "必須更新マイナーバージョン",
        "Required minor version",
        "申告されたバージョンがこれ以下のとき利用を拒否するバージョンのマイナー値です。",
        "Minor component of the version at or below which a reported version is refused."
      ),
      errorMicro: jaEnField(
        "必須更新マイクロバージョン",
        "Required micro version",
        "申告されたバージョンがこれ以下のとき利用を拒否するバージョンのマイクロ値です。",
        "Micro component of the version at or below which a reported version is refused."
      ),
      needSignature: jaEnField(
        "署名を求める",
        "Require a signature",
        "有効にすると、クライアントは申告するバージョンと一緒に、GS2-Version の CalculateSignature が作った本文（body）と署名（signature）を送る必要があり、GS2 は本文に書かれたバージョンで確認します。署名の無い申告と、署名が合わない申告は拒否されます。無効にすると、申告されたバージョンをそのまま使います。",
        "When on, the client must send, with the version it reports, the body and signature that GS2-Version's CalculateSignature made, and GS2 checks the version written in the body. A report without a signature, or with one that does not match, is refused. When off, GS2 takes the reported version as it is."
      ),
      signatureKeyId: jaEnField(
        "署名の鍵",
        "Signature key",
        "署名を求めるときに必要な、署名を作って確かめる GS2-Key の鍵です。grn:gs2:{region}:{ownerId}:key:<ネームスペース名>:key:<鍵の名前> の形式で指定します。どのプロジェクトにも最初からある鍵は grn:gs2:{region}:{ownerId}:key:default:key:default です。署名を求めないときは指定できません。",
        "GS2-Key key that makes and verifies the signatures, needed when a signature is required, as grn:gs2:{region}:{ownerId}:key:<namespace name>:key:<key name>. The key every project has from the start is grn:gs2:{region}:{ownerId}:key:default:key:default. It cannot be set when no signature is required."
      ),
    },
});

const VersionGate = defineDomainType("VersionGate", {
  singleEntry: true,
  properties: {
    assumeUserId: PT.string().masterData().required(),
    enforceOnAllRequests: PT.bool().masterData(),
    enforcementExemptSecurityPolicyId: PT.string().masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "バージョン確認",
      description:
        "バージョン確認を通過したプレイヤーをどのユーザーとして扱うかを設定します。行は 1 つ必要です。この行が無いと、プロジェクトの検査がエラーを出し、このパッケージはデプロイできません。",
    },
    en: {
      label: "Version gate",
      description:
        "Configures which user a player who passes the version check is signed in as. Exactly one row is needed: without it, project check reports an error and this package cannot be deployed.",
    },
  },
  localizedProperties: {
      id: jaEnId("バージョン確認", "version gate"),
      assumeUserId: jaEnField(
        "通過後のユーザー",
        "User after passing",
        "バージョン確認を通過したプレイヤーに発行するプロジェクトトークンの GS2-Identifier ユーザーです。grn:gs2::{ownerId}:identifier:user:<名前> の形式で指定します。このユーザーは、セキュリティポリシーを付けずに事前に作成しておきます。",
        "GS2-Identifier user whose project token a player receives on passing the version check, as grn:gs2::{ownerId}:identifier:user:<name>. Create this user beforehand, with no security policy attached."
      ),
      enforceOnAllRequests: jaEnField(
        "すべての API で確認",
        "Check on every API",
        "有効にすると、ログイン時だけでなく、プレイヤーのアクセストークンを使う API の呼び出しごとにバージョンを確認し、拒否のバージョンを上げるとログイン中のプレイヤーも次の呼び出しから止まります。対象は申告バージョンだけです。有効にできるネームスペースはプロジェクトに 1 つだけです。省略すると無効です。",
        "When on, the version is checked on every API call made with a player's access token, not only at login, so raising a refused version stops players already signed in from their next call. Only reported versions are enforced. One namespace per project can turn it on. Omitted, it is off."
      ),
      enforcementExemptSecurityPolicyId: jaEnField(
        "確認しない API",
        "APIs not checked",
        "すべての API での確認とメンテナンスで止めない API を許可する GS2-Identifier のセキュリティポリシーです。バージョン確認より前に呼ぶ API（ログインなど）を許可するものを、grn:gs2::{ownerId}:identifier:securityPolicy:<名前> の形式で指定します。",
        "GS2-Identifier security policy allowing the APIs that neither the check on every API nor a maintenance stops: those called before the version check, such as login, as grn:gs2::{ownerId}:identifier:securityPolicy:<name>."
      ),
    },
});

const Maintenance = defineDomainType("Maintenance", {
  properties: {
    metadata: PT.string().masterData(),
    schedule: PT.ref(Schedule).masterData().required(),
    denySecurityPolicyId: PT.string().masterData(),
    allowUserIds: PT.listOf(PT.string()).masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "メンテナンス",
      description:
        "スケジュールの期間中、プロジェクトの API を止めます。止められた呼び出しはバージョン確認の失敗（426）になり、バージョン確認の結果で実施中のメンテナンスが分かります。",
    },
    en: {
      label: "Maintenance",
      description:
        "Stops the project's APIs while a schedule is active. A stopped call fails like an outdated version (426), and the result of the version check lists the maintenances in progress.",
    },
  },
  localizedProperties: {
      id: jaEnId("メンテナンス", "maintenance"),
      metadata: jaEnField(
        "メタデータ",
        "Metadata",
        "バージョン確認の結果でクライアントに返す文字列です。お知らせの文面などに使います。",
        "String returned to the client in the result of the version check, such as the text of a notice."
      ),
      schedule: jaEnField(
        "期間",
        "Period",
        "メンテナンスを行う期間のスケジュールです。",
        "Schedule during which the maintenance is in effect."
      ),
      denySecurityPolicyId: jaEnField(
        "止める API",
        "APIs stopped",
        "止める API を拒否（Deny）で書いた GS2-Identifier のセキュリティポリシーです。grn:gs2::{ownerId}:identifier:securityPolicy:<名前> の形式で指定します。省略するとすべての API を止めます。",
        "GS2-Identifier security policy that denies the APIs to stop, as grn:gs2::{ownerId}:identifier:securityPolicy:<name>. Omitted, every API is stopped."
      ),
      allowUserIds: jaEnField(
        "止めないユーザー",
        "Users not stopped",
        "メンテナンス中も止めないユーザー ID です（QA のアカウントなど。100 件まで）。",
        "User IDs the maintenance does not stop, such as QA accounts (up to 100)."
      ),
    },
});

const AgreementVersionModel = defineMasterDataResource({
  model: GS2.version.VersionModel,
  mount: AgreementVersion,
  bindings: {
      name: Bind.domainProperty(Source.direct(AgreementVersion, "id")),
      approveRequirement: Bind.domainProperty(Source.direct(AgreementVersion, "required")),
      scope: Bind.static("active"),
      type: Bind.static("simple"),
      currentVersion: {
        major: Bind.domainProperty(Source.direct(AgreementVersion, "currentMajor")),
        minor: Bind.domainProperty(Source.direct(AgreementVersion, "currentMinor")),
        micro: Bind.domainProperty(Source.direct(AgreementVersion, "currentMicro")),
      },
      warningVersion: {
        major: Bind.domainProperty(Source.direct(AgreementVersion, "warningMajor")),
        minor: Bind.domainProperty(Source.direct(AgreementVersion, "warningMinor")),
        micro: Bind.domainProperty(Source.direct(AgreementVersion, "warningMicro")),
      },
      errorVersion: {
        major: Bind.domainProperty(Source.direct(AgreementVersion, "errorMajor")),
        minor: Bind.domainProperty(Source.direct(AgreementVersion, "errorMinor")),
        micro: Bind.domainProperty(Source.direct(AgreementVersion, "errorMicro")),
      },
    },
});

const AcceptVersion = defineUserDataResource({
  model: GS2.version.AcceptVersion,
  mount: AgreementVersion,
  linkedMaster: AgreementVersionModel,
  existenceProperty: "exists",
  bindings: {
    status: Bind.domainProperties([Source.direct(AgreementVersion, "status")]),
    userId: Bind.skip(),
    version: {
      major: Bind.domainProperty(Source.direct(AgreementVersion, "acceptedMajor")),
      minor: Bind.domainProperty(Source.direct(AgreementVersion, "acceptedMinor")),
      micro: Bind.domainProperty(Source.direct(AgreementVersion, "acceptedMicro")),
    },
    versionName: Bind.skip(),
  },
});

export const foundationLiveopsVersion = definePackage({
  id: "foundation-liveops-version",
  version: "0.0.5",
  usageNotes,
  display: {
    ja: {
      label: "バージョン管理",
      description:
        "利用規約の同意バージョンと、アプリやアセットのようにクライアントが申告するバージョンを確認します。確認を通過したプレイヤーが切り替わる先として、セキュリティポリシーを付けない GS2-Identifier のユーザーを事前に作成し、バージョン確認の行に指定する必要があります。",
    },
    en: {
      label: "Version Gate",
      description:
        "Checks the agreement (terms of service) versions a player accepted, and the versions a client reports, such as its app and asset versions. Requires a GS2-Identifier user with no security policy, created beforehand and named in the version gate row, for a player who passes the check to be signed in as.",
    },
  },
  dependencies: {
    "foundation-economy-schedule": "github:gs2io/gs2-studio-package",
  },
  domainTypes: [VersionGate, AgreementVersion, EmbeddedVersion, Maintenance],
  // Without a version GS2 records the one the row currently publishes.
  delegatedActions: [
    { target: AgreementVersion, methodName: "Accept", action: { targetActionKey: "Gs2Version:AcceptVersion.Accept", targetResource: AcceptVersion } },
    { target: AgreementVersion, methodName: "Reject", action: { targetActionKey: "Gs2Version:AcceptVersion.Reject", targetResource: AcceptVersion } },
  ],
  masterDataResources: [
    defineMasterDataResource({
  model: GS2.version.Namespace,
  mount: VersionGate,
  bindings: {
        name: Bind.static("Version"),
        assumeUserId: Bind.domainProperty(Source.direct(VersionGate, "assumeUserId")),
        enforceOnAllRequests: Bind.domainProperty(Source.direct(VersionGate, "enforceOnAllRequests")),
        enforcementExemptSecurityPolicyId: Bind.domainProperty(Source.direct(VersionGate, "enforcementExemptSecurityPolicyId")),
        ...Bind.nulls("acceptVersionScript", "checkVersionTriggerScriptId", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
  children: [
    AgreementVersionModel,
    defineMasterDataResource({
  model: GS2.version.VersionModel,
  mount: EmbeddedVersion,
  bindings: {
            name: Bind.domainProperty(Source.direct(EmbeddedVersion, "id")),
            scope: Bind.static("passive"),
            type: Bind.static("simple"),
            needSignature: Bind.domainProperty(Source.direct(EmbeddedVersion, "needSignature")),
            signatureKeyId: Bind.domainProperty(Source.direct(EmbeddedVersion, "signatureKeyId")),
            warningVersion: {
              major: Bind.domainProperty(Source.direct(EmbeddedVersion, "warningMajor")),
              minor: Bind.domainProperty(Source.direct(EmbeddedVersion, "warningMinor")),
              micro: Bind.domainProperty(Source.direct(EmbeddedVersion, "warningMicro")),
            },
            errorVersion: {
              major: Bind.domainProperty(Source.direct(EmbeddedVersion, "errorMajor")),
              minor: Bind.domainProperty(Source.direct(EmbeddedVersion, "errorMinor")),
              micro: Bind.domainProperty(Source.direct(EmbeddedVersion, "errorMicro")),
            },
          },
}),
    defineMasterDataResource({
  model: GS2.version.MaintenanceModel,
  mount: Maintenance,
  bindings: {
            name: Bind.domainProperty(Source.direct(Maintenance, "id")),
            metadata: Bind.domainProperty(Source.direct(Maintenance, "metadata")),
            denySecurityPolicyId: Bind.domainProperty(Source.direct(Maintenance, "denySecurityPolicyId")),
            allowUserIds: Bind.domainProperty(Source.direct(Maintenance, "allowUserIds")),
          },
  grnFieldMounts: [
    { parameterName: "scheduleEventId", mountedResource: schedule.resourceId("schedule.Namespace"), keyMappings: [
      { grnKeyName: "namespaceName", sourceKeyName: "namespaceName" },
    ] },
  ],
  grnKeyBindings: [
    { parameterName: "scheduleEventId", keyName: "eventName", directive: Bind.domainProperty(Source.direct(Maintenance, "schedule")) },
  ],
}),
  ],
}),
  ],
  userDataResources: [AcceptVersion],
  uiComponents: [
    defineUiComponent(AgreementVersion, {
      items: [
        UiItem.buttonAction("AcceptButton", "Accept", undefined, { name: "AgreementVersion" }),
        UiItem.buttonAction("RejectButton", "Reject", undefined, { name: "AgreementVersion" }),
      ],
    }),
  ],
});
