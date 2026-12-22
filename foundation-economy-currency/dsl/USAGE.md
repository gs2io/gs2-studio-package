# foundation-economy-currency

An in-game currency (coins) in GS2 Money2 wallets, with free and paid balances kept apart. Each wallet slot is one
balance; a `Wallet` row's id is its slot as a decimal string (slot 0 is `"0"`).

## In the DSL

- Using the wallet as it is needs no row and no UI: declare the dependency and call its transforms.
  - `DepositFreeCurrency` gives free coins (a reward), `DepositCurrency` gives paid coins at a price.
  - `WithdrawCurrency` spends free coins first and then paid ones, unless the game overrides the namespace's
    `currencyUsagePriority` (GS2 Studio 2026.12.35 or later); `paidOnly: true` spends paid only.
    `WithdrawPaidCurrency` spends paid coins only.
  - These four take the wallet `slot`. Use one slot for the game's coins and the same slot in the game.
- Append them to another package's action lists in an overlay, such as a quest's `completeAcquireActions` or a shop
  product's `consumeActions`, with `currency.transformCall(...)`.

## Selling on the stores

The package ships the one `CurrencyStore` row, `currencystore`, which the GS2 Money2 namespace is made from. Its store
settings are empty, so GS2 refuses App Store and Google Play receipts, and `VerifyReceipt` fails for any real
purchase. Before selling on a store, set that store's settings in an overlay of the row:

```ts
overlayInstance(currency.type("CurrencyStore"), "currencystore", {
  overrides: {
    appleAppStoreBundleId: "com.example.game",
    googlePlayPackageName: "com.example.game",
    googlePlayPublicKey: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...",
  },
})
```

- `appleAppStoreBundleId`: the app's bundle ID, in the App Information of App Store Connect.
- `googlePlayPackageName` and `googlePlayPublicKey`: the app's package name, and the license key (a Base64 string) in
  the app's Monetization setup in Play Console. Set both: GS2 refuses Google Play receipts while either is empty. The
  key is public, not a secret.
- Leave the settings of a store the game does not sell on empty. `enableFakeReceipt` stays `Reject` in production:
  `Accept` lets anyone receive paid currency with a fake receipt. To accept fake receipts while the game is developed,
  override it per build (GS2 Studio 2026.12.28 or later): `enableFakeReceipt: byProfile({ development: "Accept",
  release: "Reject" })`. `project check --release` and the `--release` of `deploy` and `sync` refuse a release build
  that accepts fake receipts, or that sells store products without a store's settings.

## In the game

- Place a `WalletHandler` whose Inspector field `_slot` is the slot (`0` for slot 0), and put the package's labels
  below it: `WalletFreeBalanceLabel`, `WalletPaidBalanceLabel`, and `WalletTotalBalanceLabel`, which shows free and
  paid together, the amount `WithdrawCurrency` can spend.
- When a type has labels for the parts of one amount and one for their total, show the total unless the user asks for
  a part: here `WalletTotalBalanceLabel`, not the free or paid balance alone.
- To allow a button only while the player can pay, read the same row from an `interactable` on the button's type:
  `UiCond.gte(UiSource.rowProp(currency.type("Wallet"), "0", "total"), UiSource.prop("<price>"))`.
