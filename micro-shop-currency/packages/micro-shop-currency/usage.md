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
- `XXX` is the ISO 4217 code for no currency. The package's live demos use it for test purchases with fake receipts;
  a game that sells only in real currencies removes it.
- To try purchases in the Unity editor, accept fake receipts in the game's package:
  `overlayInstance(currency.type("CurrencyStore"), "currencystore", { overrides: { enableFakeReceipt: "Accept" } })`,
  and buy at the `XXX` price (see "In the game").
- With `Accept`, anyone can buy every product for free. Set it back to `Reject` (remove the overlay) before the game is
  released; `dsl build` and `project check` warn while it is `Accept`.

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
