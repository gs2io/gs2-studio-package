# micro-shop-currency

A shop that sells the coins of `foundation-economy-currency` for real money. Its overlay of `StoreProduct` adds how
many coins a product gives (`count`) and its `prices`, one per `CurrencyType`. Each `CurrencyType` row is one GS2
showcase, listing the products priced in that currency.

## In the DSL

- The package ships the currency types `JPY`, `USD` and `XXX`, and no product. Author each `StoreProduct` row of
  `foundation-economy-currency` with this package's `count` and `prices`:

  ```ts
  instance(currency.type("StoreProduct"), "coins_100", {
    [currency.propertyId("StoreProduct", "appleAppStoreProductId")]: "coins_100",
    [currency.propertyId("StoreProduct", "googlePlayProductId")]: "coins_100",
    [shop.propertyId("StoreProduct", "count")]: 100,
    [shop.propertyId("StoreProduct", "prices")]: shop.inlineElements("StoreProduct", "prices", [
      { currencyType: "JPY", price: 160 },
      { currencyType: "USD", price: 0.99 },
    ]),
  });
  ```

- Every currency type needs at least one price: a showcase with no product cannot be deployed, and the build names
  the currency type. Give each one a price, or remove a currency type the game does not sell in:
  `overlayInstance(shop.type("CurrencyType"), "XXX", { suppressed: true })` removes its showcase too.
- `XXX` is the ISO 4217 code for no currency. The package's live demos use it for test purchases with fake receipts.
  A game that keeps it for development leaves it out of the release build, with each product's `XXX` price (GS2
  Studio 2026.12.28 or later): `overlayInstance(shop.type("CurrencyType"), "XXX", { suppressed: byProfile({
  development: false, release: true }) })`, and in each product row `prices: [{ currencyType: "JPY", price: 160 },
  ...developmentOnly([{ currencyType: "XXX", price: 1 }])]`. A price in a currency type the release build leaves
  out keeps the release build from being sent.
- To try purchases in the Unity editor, accept fake receipts in the development build only:
  `overlayInstance(currency.type("CurrencyStore"), "currencystore", { overrides: { enableFakeReceipt: byProfile({
  development: "Accept", release: "Reject" }) } })`, and buy at the `XXX` price (see "In the game").
- With `Accept`, anyone can buy every product for free. `dsl build --profile release` builds the release build with
  `Reject`, and `project check --release` and the `--release` of `deploy` and `sync` refuse a build that accepts fake
  receipts. With a GS2 Studio before 2026.12.28, set it back to `Reject` (remove the overlay) before the game is
  released.

## In the game

- A product's `count` is read from the showcase, so only the binders of a `StoreProductListHandler` (whose
  `_showcaseName` is the currency type's row id) have it. A `StoreProductHandler` placed with a product's `_id` reads
  the product alone, not a showcase, and its `count` is 0: GS2 lists a product once per currency type it is priced in,
  so the id does not say which showcase to read. Show `StoreProductCountLabel` or `StoreProductCountValue` below an
  item of the list, not below a `StoreProductHandler`.
- The package has no buy button. A purchase calls the generated `Buy(storeProductId, config)` of a
  `StoreProductPricesBinder` (the product's price in one currency type). Its `config` must carry `slot`, the wallet
  slot of `foundation-economy-currency` that receives the coins:
  `new Gs2.Unity.Gs2Showcase.Model.EzConfig { Key = "slot", Value = "0" }`.
- `Buy` pays through Unity IAP (`com.unity.purchasing`). Without that package in the Unity project, `Buy` throws
  `NotSupportedException`; a real-money purchase always needs it.
- A test purchase buys a product's `XXX` price while `CurrencyStore` accepts fake receipts (see "In the DSL"). With
  Unity IAP installed, call `Buy` as for a real purchase, as the live demo's
  `micro-shop-currency/live-demo/unity/Assets/Showroom/StoreProductBuyButton.cs` in `github:gs2io/gs2-studio-package`
  does. Without it, call the generated `BuyWithFakeReceipt(config)` of the same binder instead, with the same `config`
  and no store product id; it needs io.gs2.bind 2026.12.1 or later, which `codegen unity` asks for when it generates
  the method.
- `Buy` confirms the store order only after GS2 has granted it. When the game stops in between, the order stays
  pending in the store: a game that starts Unity IAP itself at launch receives it then (`Buy` starts Unity IAP only
  when it buys). Grant such an order, or a purchase the game made through its own store code, with the generated
  `BuyWithReceipt(receipt, transactionId, config)` of the same binder (GS2 Studio 2026.12.22 or later generates it),
  which starts no purchase: pass the store's unified receipt (`Store`, `Payload` and `TransactionID`), its transaction
  id and the same `config` as for `Buy`, then confirm the order in the store once it returns.
  - A receipt GS2 has already granted is granted once only. Sent again with the same transaction id and the same
    receipt within an hour of the grant, GS2 answers with the first result; otherwise it refuses with
    `money2.event.transactionId.error.alreadyExists`, also when the receipt was granted to another account on the
    device. Either way the order was granted: confirm it in the store, and do not show the purchase as failed.
