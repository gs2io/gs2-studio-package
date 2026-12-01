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

## In the game

- The package has no buy button. A purchase calls the generated `Buy(storeProductId, config)` of a
  `StoreProductPricesBinder` (the product's price in one currency type). Its `config` must carry `slot`, the wallet
  slot of `foundation-economy-currency` that receives the coins:
  `new Gs2.Unity.Gs2Showcase.Model.EzConfig { Key = "slot", Value = "0" }`.
- The live demo's `micro-shop-currency/live-demo/unity/Assets/Showroom/StoreProductBuyButton.cs` in
  `github:gs2io/gs2-studio-package` shows a test purchase this way.
