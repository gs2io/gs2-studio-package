import {
  Bind,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUserDataResource,
  dependencyPackage,
  instance,
  PT,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import scheduleSurface from "../../foundation-economy-schedule/dsl/dependency-surface.json";

import usageNotes from "./USAGE.md?raw";

const schedule = dependencyPackage(scheduleSurface);

const SCHEDULE_NAMESPACE_RESOURCE_ID = schedule.resourceId("schedule.Namespace");

const StoreSubscription = defineDomainType("StoreSubscription", {
  properties: {
    appleSubscriptionGroupIdentifier: PT.string().masterData(),
    googlePlayProductId: PT.string().masterData(),
    renewalTrigger: PT.string().assetDelivery().required(),
    triggerExtendMode: PT.enum("just", "rollupHour").masterData(),
    rollupHour: PT.int32().masterData(),
    triggerStartMode: PT.enum("renew", "keep").masterData(),
    reallocateSpanDays: PT.int32().masterData(),
    status: PT.enum("active", "inactive").userData().required(),
    expiresAt: PT.timestamp().userData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "サブスク商品",
      description: "App Store・Google Playの商品識別子、更新トリガー、有効期限を設定・管理します。",
    },
    en: {
      label: "Subscription",
      description:
        "Configures store product identifiers and renewal triggers, and tracks subscription status and expiration.",
    },
  },
  localizedProperties: {
      id: jaEnId("サブスクリプション商品", "subscription product"),
      appleSubscriptionGroupIdentifier: jaEnField(
        "App StoreサブスクリプショングループID",
        "App Store subscription group ID",
        "App Store Connectで登録したサブスクリプショングループの識別子です。",
        "Subscription group identifier registered in App Store Connect."
      ),
      googlePlayProductId: jaEnField(
        "Google Play商品ID",
        "Google Play product ID",
        "Google Play Consoleで登録した定期購入商品の識別子です。",
        "Subscription product identifier registered in Google Play Console."
      ),
      renewalTrigger: jaEnField(
        "更新トリガー",
        "Renewal trigger",
        "サブスクリプション更新時に発火するスケジュールトリガーです。",
        "Schedule trigger fired whenever the subscription renews."
      ),
      triggerExtendMode: jaEnField(
        "トリガー延長方式",
        "Trigger extension mode",
        "更新日時をそのまま使うか指定時刻へ丸めるかを設定します。",
        "Whether renewal extends exactly or is rounded to a configured hour."
      ),
      rollupHour: jaEnField(
        "丸め時刻",
        "Rollup hour",
        "更新トリガーを丸める場合の時刻です。",
        "Hour used when renewal triggers are rounded.",
        { ja: "時", en: "hour" }
      ),
      triggerStartMode: jaEnField(
        "トリガー開始日時の扱い",
        "Trigger start mode",
        "更新やレシートの再割り当てのとき、引かれているトリガーの開始日時を変えるかを設定します。renew は更新した時刻に変えます。keep は加入が続いている間は変えず、有効期限だけを延ばします。空なら renew です。トリガーの期間に貯まる放置報酬を更新で失わせないときは keep にします。",
        "Whether a renewal, or assigning the receipt again, changes the start time of the trigger already pulled. renew changes it to the time of the update. keep leaves it while the subscription continues and only extends the expiration. Empty means renew. Use keep so that idle rewards built up over the trigger's period are not lost at a renewal."
      ),
      reallocateSpanDays: jaEnField(
        "再請求猶予期間",
        "Reallocation period",
        "期限前にストアが再請求を行える期間です。",
        "Period before expiration during which the store may re-bill.",
        { ja: "日", en: "days" }
      ),
      status: jaEnField(
        "加入状態",
        "Subscription status",
        "プレイヤーの現在のサブスクリプション加入状態です。",
        "Player's current subscription status."
      ),
      expiresAt: jaEnField(
        "有効期限",
        "Expiration time",
        "プレイヤーのサブスクリプションが失効する日時です。",
        "Time when the player's subscription expires."
      ),
    },
});

const SubscriptionStore = defineDomainType("SubscriptionStore", {
  singleEntry: true,
  properties: {
    appleAppStoreBundleId: PT.string().masterData(),
    appleAppStoreIssuerId: PT.string().masterData(),
    appleAppStoreKeyId: PT.string().masterData(),
    appleAppStorePrivateKeyPem: PT.string().masterData(),
    googlePlayPackageName: PT.string().masterData(),
    googlePlayPublicKey: PT.string().masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "サブスクリプションのストア",
      description:
        "サブスクリプションの名前空間の、App Store・Google Play の設定です。ストアの設定が空なら、そのストアで買ったサブスクリプションをプレイヤーに割り当てられません。",
    },
    en: {
      label: "Subscription store",
      description:
        "App Store and Google Play settings of the subscription namespace. While a store's settings are empty, subscriptions bought on that store cannot be assigned to players.",
    },
  },
  localizedProperties: {
      id: jaEnId("サブスクリプションのストア", "subscription store"),
      appleAppStoreBundleId: jaEnField(
        "App Store のバンドル ID",
        "App Store bundle ID",
        "App Store で売るアプリのバンドル ID（例 com.example.game）です。App Store Connect のアプリの「App 情報」にあります。空なら App Store で買ったサブスクリプションを割り当てられません。",
        "Bundle ID of the app sold on the App Store, such as com.example.game, shown in the app's App Information in App Store Connect. While it is empty, subscriptions bought on the App Store cannot be assigned."
      ),
      appleAppStoreIssuerId: jaEnField(
        "App Store の Issuer ID",
        "App Store issuer ID",
        "App 内課金の鍵の Issuer ID です。App Store Connect の「ユーザとアクセス」→「統合」→「App 内課金」にあります。GS2 はこの鍵で App Store Server API に契約の状態を問い合わせます。空なら App Store で買ったサブスクリプションを割り当てられません。",
        "Issuer ID of the In-App Purchase key, shown in Users and Access > Integrations > In-App Purchase in App Store Connect. GS2 asks the App Store Server API for a subscription's state with this key. While it is empty, subscriptions bought on the App Store cannot be assigned."
      ),
      appleAppStoreKeyId: jaEnField(
        "App Store のキー ID",
        "App Store key ID",
        "App Store Connect の「ユーザとアクセス」→「統合」→「App 内課金」で作った鍵の ID です。空なら App Store で買ったサブスクリプションを割り当てられません。",
        "ID of the key made in Users and Access > Integrations > In-App Purchase in App Store Connect. While it is empty, subscriptions bought on the App Store cannot be assigned."
      ),
      appleAppStorePrivateKeyPem: jaEnField(
        "App Store の秘密鍵（PEM）",
        "App Store private key (PEM)",
        "その鍵を作ったときにダウンロードした .p8 ファイルの全文です（最初の行から最後の行まで、改行も含めて）。改行が消えると GS2 は鍵を読めず、配備は通っても加入の割り当てで失敗します。秘密の値なので、ここには書かず、秘密の値の名前だけを置いてください（表ではセルの編集欄の鍵のボタン、DSL では secret('名前')。GS2 Studio 2026.12.37 以降）。鍵の全文は配備するときに渡します。ゲームのコードには入りません。空なら App Store で買ったサブスクリプションを割り当てられません。",
        "The whole .p8 file of the key, line breaks included: without them GS2 cannot read the key, and assigning a subscription fails though deploy passes. It is a secret, so do not write it here: put a secret's name only, with the key button of the cell's editor or as secret('NAME') in the DSL (GS2 Studio 2026.12.37 or later), and give the whole key when you deploy. The generated game code never holds it. While it is empty, App Store subscriptions cannot be assigned."
      ),
      googlePlayPackageName: jaEnField(
        "Google Play のパッケージ名",
        "Google Play package name",
        "Google Play で売るアプリのパッケージ名（例 com.example.game）です。Play Console のアプリの一覧にあります。ライセンス公開鍵と一緒に入れます。GS2 は自分のサービスアカウントで Google Play に契約の状態を問い合わせ、Google Play からの通知もこの名前で名前空間に届けます。空なら Google Play で買ったサブスクリプションを割り当てられません。",
        "Package name of the app sold on Google Play, such as com.example.game, shown in the app list of Play Console. Set it together with the license public key. GS2 asks Google Play for a subscription's state with its own service account, and delivers Google Play's notifications to the namespace by this name. While it is empty, subscriptions bought on Google Play cannot be assigned."
      ),
      googlePlayPublicKey: jaEnField(
        "Google Play のライセンス公開鍵",
        "Google Play license public key",
        "Play Console のアプリの「収益化のセットアップ」にあるライセンス鍵（Base64 の文字列）です。公開鍵なので秘密ではありません。GS2 は加入の割り当てと引き継ぎで、レシートの署名をこの鍵で検証します。空なら Google Play で買ったサブスクリプションを割り当てられません。",
        "The license key (a Base64 string) in the app's Monetization setup in Play Console. It is a public key, not a secret. GS2 verifies the receipt's signature with it when assigning a subscription or taking it over. While it is empty, subscriptions bought on Google Play cannot be assigned."
      ),
    },
});

const StoreSubscriptionContentModel = defineMasterDataResource({
  model: GS2.money2.StoreSubscriptionContentModel,
  mount: StoreSubscription,
  bindings: {
      name: Bind.domainProperty(Source.direct(StoreSubscription, "id")),
      metadata: Bind.static(""),
      triggerName: Bind.domainProperty(Source.direct(StoreSubscription, "renewalTrigger")),
      triggerExtendMode: Bind.domainProperty(Source.direct(StoreSubscription, "triggerExtendMode")),
      rollupHour: Bind.domainProperty(Source.direct(StoreSubscription, "rollupHour")),
      triggerStartMode: Bind.domainProperty(Source.direct(StoreSubscription, "triggerStartMode")),
      reallocateSpanDays: Bind.domainProperty(
        Source.direct(StoreSubscription, "reallocateSpanDays")
      ),
      appleAppStore: {
        subscriptionGroupIdentifier: Bind.domainProperty(
          Source.direct(StoreSubscription, "appleSubscriptionGroupIdentifier")
        ),
      },
      googlePlay: {
        productId: Bind.domainProperty(Source.direct(StoreSubscription, "googlePlayProductId")),
      },
    },
  grnFieldMounts: [
    { parameterName: "scheduleNamespaceId", mountedResource: SCHEDULE_NAMESPACE_RESOURCE_ID, keyMappings: [
      { grnKeyName: "namespaceName", sourceKeyName: "namespaceName" },
    ] },
  ],
});

export const microShopSubscription = definePackage({
  id: "micro-shop-subscription",
  version: "0.0.6",
  usageNotes,
  display: {
    ja: {
      label: "サブスクリプション",
      description:
        "月額パスなどの継続課金を扱います。更新のたびにスケジュールのトリガーが引かれ、加入状況と有効期限を保持します。",
    },
    en: {
      label: "Subscriptions",
      description:
        "Handles recurring store purchases such as a monthly pass, pulling a schedule trigger on each renewal and tracking who currently holds it.",
    },
  },
  dependencies: {
    "foundation-economy-schedule": "github:gs2io/gs2-studio-package",
  },
  domainTypes: [SubscriptionStore, StoreSubscription],
  instances: [
    instance(SubscriptionStore, "subscriptionstore", {}),
  ],
  masterDataResources: [
    defineMasterDataResource({
  model: GS2.money2.Namespace,
  mount: SubscriptionStore,
  bindings: {
        name: Bind.static("Subscription"),
        currencyUsagePriority: Bind.static("PrioritizeFree"),
        sharedFreeCurrency: Bind.static(false),
        // With every member of a store unset the deploy leaves that store out, and GS2 refuses its subscriptions.
        platformSetting: {
          appleAppStore: {
            bundleId: Bind.domainProperty(Source.direct(SubscriptionStore, "appleAppStoreBundleId")),
            // GS2 reads a subscription through the App Store Server API with this key and never reads the shared secret.
            issuerId: Bind.domainProperty(Source.direct(SubscriptionStore, "appleAppStoreIssuerId")),
            keyId: Bind.domainProperty(Source.direct(SubscriptionStore, "appleAppStoreKeyId")),
            privateKeyPem: Bind.domainProperty(
              Source.direct(SubscriptionStore, "appleAppStorePrivateKeyPem")
            ),
            sharedSecretKey: Bind.null(),
          },
          googlePlay: {
            packageName: Bind.domainProperty(Source.direct(SubscriptionStore, "googlePlayPackageName")),
            // GS2 verifies the signature of the receipt with this key when it assigns a subscription or takes it over.
            publicKey: Bind.domainProperty(Source.direct(SubscriptionStore, "googlePlayPublicKey")),
          },
          // GS2 assigns no subscription from a fake receipt, so the namespace refuses them.
          fake: { acceptFakeReceipt: Bind.static("Reject") },
        },
        ...Bind.nulls(
          "changeSubscriptionStatusNotification",
          "depositBalanceScript",
          "withdrawBalanceScript",
          "verifyReceiptScript",
          "subscribeScript",
          "renewScript",
          "unsubscribeScript",
          "takeOverScript",
          "logSetting"
        ),
        transactionSettingV2: transactionSettingV2(),
      },
  locked: {
    "platformSetting.fake.acceptFakeReceipt": {
      ja: "テスト用のレシートではサブスクリプションが割り当てられないため",
      en: "GS2 assigns no subscription from a fake receipt",
    },
  },
  children: [
    StoreSubscriptionContentModel,
  ],
}),
  ],
  userDataResources: [
    defineUserDataResource({
  model: GS2.money2.SubscriptionStatus,
  mount: StoreSubscription,
  bindings: {
        contentName: Bind.domainProperty(Source.direct(StoreSubscription, "id")),
        status: Bind.domainProperties([Source.direct(StoreSubscription, "status")]),
        expiresAt: Bind.domainProperties([Source.direct(StoreSubscription, "expiresAt")]),
        userId: Bind.skip(),
      },
}),
  ],
});
