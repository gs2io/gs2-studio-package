import {
  Bind,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUiComponent,
  defineUserDataResource,
  instance,
  OutputMap,
  PT,
  Source,
  transactionSettingV2,
  UiItem,
  UiSource,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import usageNotes from "./USAGE.md?raw";

const Wallet = defineDomainType("Wallet", {
  properties: {
    free: PT.int32().userData().required(),
    paid: PT.int32().userData().required(),
    total: PT.int32().userData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "ウォレット",
      description: "プレイヤーの1つのウォレットスロットにある有償・無償通貨の残高です。",
    },
    en: {
      label: "Wallet",
      description: "A player's paid and free currency balances in one GS2 Money2 wallet slot.",
    },
  },
  localizedProperties: {
      id: jaEnField(
        "ID",
        "ID",
        'GS2 Money2 のウォレットのスロット番号を10進の文字列にしたものです（スロット 0 は "0"）。このパッケージの transform の slot 引数と同じウォレットを指します。行は不要で、作成してもデプロイ内容と生成コードは変わりません。',
        'GS2 Money2 wallet slot number as a decimal string (slot 0 is "0"). The slot parameter of this package\'s transforms names the same wallet. No row is needed; an authored row changes neither deploy output nor generated code.'
      ),
      free: jaEnField(
        "無償残高",
        "Free balance",
        "無償通貨の現在残高です。",
        "Current free-currency balance.",
        { ja: "通貨", en: "currency" }
      ),
      paid: jaEnField(
        "有償残高",
        "Paid balance",
        "有償通貨の現在残高です。",
        "Current paid-currency balance.",
        { ja: "通貨", en: "currency" }
      ),
      total: jaEnField(
        "合計残高",
        "Total balance",
        "有償・無償通貨を合わせた現在残高です。",
        "Current combined paid and free currency balance.",
        { ja: "通貨", en: "currency" }
      ),
    },
});

const StoreProduct = defineDomainType("StoreProduct", {
  properties: {
    appleAppStoreProductId: PT.string().masterData(),
    googlePlayProductId: PT.string().masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "ストア商品",
      description: "ストア商品とApp Store・Google Playの商品IDの対応を設定します。",
    },
    en: {
      label: "Store product",
      description: "Maps a store product to its App Store and Google Play product identifiers.",
    },
  },
  localizedProperties: {
      id: jaEnId("ストア商品", "store product"),
      appleAppStoreProductId: jaEnField(
        "App Store商品ID",
        "App Store product ID",
        "App Store Connectで登録した商品の識別子です。",
        "Product identifier registered in App Store Connect."
      ),
      googlePlayProductId: jaEnField(
        "Google Play商品ID",
        "Google Play product ID",
        "Google Play Consoleで登録した商品の識別子です。",
        "Product identifier registered in Google Play Console."
      ),
    },
});

const CurrencyStore = defineDomainType("CurrencyStore", {
  singleEntry: true,
  properties: {
    enableFakeReceipt: PT.enum("Accept", "Reject").masterData().required(),
    appleAppStoreBundleId: PT.string().masterData(),
    googlePlayPackageName: PT.string().masterData(),
    googlePlayPublicKey: PT.string().masterData(),
  },
  localizedDisplay: {
    ja: {
      label: "通貨ストア",
      description:
        "テスト購入を受け付けるかと、App Store・Google Play のレシートを検証するためのアプリの設定です。ストアの設定が空なら、そのストアで買った通貨を受け取れません。",
    },
    en: {
      label: "Currency store",
      description:
        "Whether test purchases are accepted, and the app settings App Store and Google Play receipts are verified with. While a store's settings are empty, currency bought on that store cannot be received.",
    },
  },
  localizedProperties: {
      id: jaEnId("通貨ストア", "currency store"),
      enableFakeReceipt: jaEnField(
        "テストレシート",
        "Test receipts",
        "テスト購入用の偽レシートを受け付けるかを設定します。",
        "Whether fake receipts used for test purchases are accepted."
      ),
      appleAppStoreBundleId: jaEnField(
        "App Store のバンドル ID",
        "App Store bundle ID",
        "App Store で売るアプリのバンドル ID（例 com.example.game）です。App Store Connect のアプリの「App 情報」にあります。空なら App Store のレシートを検証できず、App Store での購入を断ります。",
        "Bundle ID of the app sold on the App Store, such as com.example.game, shown in the app's App Information in App Store Connect. While it is empty, App Store receipts cannot be verified and App Store purchases are refused."
      ),
      googlePlayPackageName: jaEnField(
        "Google Play のパッケージ名",
        "Google Play package name",
        "Google Play で売るアプリのパッケージ名（例 com.example.game）です。Play Console のアプリの一覧にあります。ライセンス公開鍵と一緒に入れます。空なら Google Play のレシートを検証できず、Google Play での購入を断ります。",
        "Package name of the app sold on Google Play, such as com.example.game, shown in the app list of Play Console. Set it together with the license public key. While it is empty, Google Play receipts cannot be verified and Google Play purchases are refused."
      ),
      googlePlayPublicKey: jaEnField(
        "Google Play のライセンス公開鍵",
        "Google Play license public key",
        "Play Console のアプリの「収益化のセットアップ」にあるライセンス鍵（Base64 の文字列）です。公開鍵なので秘密ではありません。空なら Google Play のレシートの署名を検証できず、Google Play での購入を断ります。",
        "The license key (a Base64 string) in the app's Monetization setup in Play Console. It is a public key, not a secret. While it is empty, the signature of Google Play receipts cannot be verified and Google Play purchases are refused."
      ),
    },
});

const SLOT_PARAMETER =
  'GS2 Money2 wallet slot. The Wallet whose id is the slot as a decimal string (slot 0 is "0") shows its balance; no Wallet row is needed. Free and paid balances are separate per slot.';

const Namespace = defineMasterDataResource({
  model: GS2.money2.Namespace,
  mount: CurrencyStore,
  bindings: {
      name: Bind.static("Currency"),
      changeSubscriptionStatusNotification: Bind.null(),
      currencyUsagePriority: Bind.static("PrioritizeFree"),
      ...Bind.nulls("depositBalanceScript", "logSetting"),
      // With every member of a store unset the deploy leaves that store out, and GS2 refuses its receipts.
      platformSetting: {
        appleAppStore: {
          bundleId: Bind.domainProperty(Source.direct(CurrencyStore, "appleAppStoreBundleId")),
          // GS2 verifies a consumable's receipt by its signature and the bundle ID. The legacy receipt check takes the
          // shared secret only as an option, and the App Store Server API keys are for subscriptions.
          ...Bind.nulls("issuerId", "keyId", "privateKeyPem", "sharedSecretKey"),
        },
        fake: {
          acceptFakeReceipt: Bind.domainProperty(Source.direct(CurrencyStore, "enableFakeReceipt")),
        },
        googlePlay: {
          packageName: Bind.domainProperty(Source.direct(CurrencyStore, "googlePlayPackageName")),
          publicKey: Bind.domainProperty(Source.direct(CurrencyStore, "googlePlayPublicKey")),
        },
      },
      renewScript: Bind.null(),
      sharedFreeCurrency: Bind.static(false),
      ...Bind.nulls("subscribeScript", "takeOverScript"),
      transactionSettingV2: transactionSettingV2(),
      ...Bind.nulls("unsubscribeScript", "verifyReceiptScript", "withdrawBalanceScript"),
    },
  children: [
    defineMasterDataResource({
  model: GS2.money2.StoreContentModel,
  mount: StoreProduct,
  bindings: {
          name: Bind.domainProperty(Source.direct(StoreProduct, "id")),
          appleAppStore: {
            productId: Bind.domainProperty(Source.direct(StoreProduct, "appleAppStoreProductId")),
          },
          googlePlay: {
            productId: Bind.domainProperty(Source.direct(StoreProduct, "googlePlayProductId")),
          },
        },
}),
  ],
});

const DepositFreeCurrencyTransform = defineActionTransform("DepositFreeCurrency", {
  category: "acquire",
  parameters: {
    slot: { type: PT.int32(), description: SLOT_PARAMETER },
    count: {
        type: PT.int32(),
        description: "Amount of free currency to deposit (price 0).",
      },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Money2:DepositByUserId",
    resource: () => Namespace,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      slot: OutputMap.parameter("slot"),
      "depositTransactions[0].price": OutputMap.static(0),
      "depositTransactions[0].currency": OutputMap.static(""),
      "depositTransactions[0].count": OutputMap.parameter("count"),
    },
  },
  ],
});

const DepositCurrencyTransform = defineActionTransform("DepositCurrency", {
  category: "acquire",
  parameters: {
    slot: { type: PT.int32(), description: SLOT_PARAMETER },
    count: {
        type: PT.int32(),
        description: "Amount of currency to deposit; it is paid currency when price > 0.",
      },
    currencyType: {
        type: PT.string(),
        description:
          "ISO currency code of the purchase price, such as JPY; used only when price > 0.",
      },
    price: {
        type: PT.float64(),
        description:
          "Purchase price in currencyType; GS2 Money2 treats a deposit with price 0 as free currency.",
      },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Money2:DepositByUserId",
    resource: () => Namespace,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      slot: OutputMap.parameter("slot"),
      "depositTransactions[0].price": OutputMap.parameter("price"),
      "depositTransactions[0].currency": OutputMap.parameter("currencyType"),
      "depositTransactions[0].count": OutputMap.parameter("count"),
    },
  },
  ],
});

const WithdrawCurrencyTransform = defineActionTransform("WithdrawCurrency", {
  category: "consume",
  parameters: {
    slot: { type: PT.int32(), description: SLOT_PARAMETER },
    paidOnly: {
        type: PT.bool(),
        required: false,
        description:
          "When true, only paid currency is withdrawn; otherwise the namespace's currencyUsagePriority decides which is used first: free currency, unless the game overrides it.",
      },
    count: { type: PT.int32(), description: "Amount of currency to withdraw." },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Money2:WithdrawByUserId",
    resource: () => Namespace,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      slot: OutputMap.parameter("slot"),
      withdrawCount: OutputMap.parameter("count"),
      paidOnly: OutputMap.parameter("paidOnly"),
    },
  },
  ],
});

const WithdrawPaidCurrencyTransform = defineActionTransform("WithdrawPaidCurrency", {
  category: "consume",
  parameters: {
    slot: { type: PT.int32(), description: SLOT_PARAMETER },
    count: {
        type: PT.int32(),
        description: "Amount of paid currency to withdraw.",
      },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Money2:WithdrawByUserId",
    resource: () => Namespace,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      slot: OutputMap.parameter("slot"),
      withdrawCount: OutputMap.parameter("count"),
      paidOnly: OutputMap.static(true),
    },
  },
  ],
});

const VerifyReceiptTransform = defineActionTransform("VerifyReceipt", {
  category: "consume",
  parameters: {
    contentName: {
        type: PT.ref(StoreProduct),
        description: "StoreProduct id, which is the GS2 Money2 store content model name.",
      },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Money2:VerifyReceiptByUserId",
    resource: () => Namespace,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      contentName: OutputMap.parameter("contentName"),
      receipt: OutputMap.placeholder("#{receipt}"),
    },
  },
  ],
});

export const foundationEconomyCurrency = definePackage({
  id: "foundation-economy-currency",
  version: "0.0.6",
  usageNotes,
  display: {
    ja: {
      label: "通貨",
      description:
        "ゲーム内通貨（コインなど）の残高（ウォレット）を扱います。報酬などで配る無償通貨と、購入した有償通貨を分けて管理します。通貨を購入するストア商品も扱えます。",
    },
    en: {
      label: "Currency",
      description:
        "Manages an in-game currency balance (wallet), such as coins, keeping free currency given as rewards apart from paid currency that players buy. It also handles the store products that sell the currency.",
    },
  },
  domainTypes: [Wallet, StoreProduct, CurrencyStore],
  instances: [
    instance(CurrencyStore, "currencystore", { enableFakeReceipt: "Reject" }),
  ],
  masterDataResources: [
    Namespace,
  ],
  userDataResources: [
    defineUserDataResource({
  model: GS2.money2.Wallet,
  mount: Wallet,
  bindings: {
        // Use the exposed wallet slot as identity; a separate slot property would duplicate the reserved id.
        slot: Bind.domainProperty(Source.direct(Wallet, "id")),
        summary: {
          free: Bind.domainProperty(Source.direct(Wallet, "free")),
          paid: Bind.domainProperty(Source.direct(Wallet, "paid")),
          total: Bind.domainProperty(Source.direct(Wallet, "total")),
        },
        userId: Bind.skip(),
        walletId: Bind.skip(),
        sharedFreeCurrency: Bind.skip(),
      },
}),
  ],
  actionTransforms: [DepositFreeCurrencyTransform, DepositCurrencyTransform, WithdrawCurrencyTransform, WithdrawPaidCurrencyTransform, VerifyReceiptTransform],
  uiComponents: [
    defineUiComponent(Wallet, {
  items: [
    UiItem.label("FreeBalanceLabel", UiSource.prop("free"), { name: "FreeBalance" }),
    UiItem.label("PaidBalanceLabel", UiSource.prop("paid"), { name: "PaidBalance" }),
    UiItem.label("TotalBalanceLabel", UiSource.prop("total"), { name: "TotalBalance" }),
  ],
}),
  ],
});
