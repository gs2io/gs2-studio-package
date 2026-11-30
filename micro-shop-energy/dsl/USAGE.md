# micro-shop-energy

A shop of products that refill a stamina of `foundation-economy-energy`. Each `EnergyProduct` row is one product:
the `Energy` row it refills (`energy`) and by how much (`recoveryValue`).

## In the DSL

- The package ships no product and no price. Author each product with
  `instance(shop.type("EnergyProduct"), "<id>", { energy: "<Energy row id>", recoveryValue: <n> })`, or with an
  overlay of the type when you add properties to it.
- A product costs what its `consumeActions` consume, and nothing when that list is empty. To charge coins of
  `foundation-economy-currency`, add a price property in an overlay and append that package's `WithdrawCurrency` to
  `consumeActions`:

  ```ts
  const EnergyProduct = defineOverlayDomainType("EnergyProduct", shop.overlay("EnergyProduct"), {
    properties: { priceCoins: PT.int32().assetDelivery().required() },
    actionPropertyTransforms: prop => [
      {
        targetProperty: "consumeActions",
        mode: "append",
        ...currency.transformCall("WithdrawCurrency", {
          slot: { kind: "static", value: 0 },
          count: prop("priceCoins"),
        }),
      },
    ],
  });
  ```

  `.assetDelivery()` lets the game show the price and compare it with the wallet. `WithdrawCurrency` uses free
  coins first; `WithdrawPaidCurrency` takes paid coins only.
- Declare `foundation-economy-currency` as a dependency too. `slot` is the wallet slot whose coins pay; the game
  shows the same slot with a `WalletHandler`.

## In the game

- Use the package's `EnergyProductBuyButton` (surface key `BuyButton`) for the purchase; do not write one. One press
  runs the product's `consumeActions` and the refill in one GS2 transaction: when GS2 refuses the charge (too few
  coins), nothing is refilled.
- Put the button below a handler of the product: an `EnergyProductListItemHandler` in the item prefab of an
  `EnergyProductListHandler`, or of an `EnergyProductListByEnergyHandler` below the `EnergyHandler` of the stamina it
  refills.
- The refill stops at the stamina's maximum (`overflowedMaximum` when the stamina sets `useOverflow`), so a purchase
  at the maximum still charges the full price. Allow the button only while the player can pay, with an
  `interactable` on `EnergyProduct`, such as
  `UiCond.gte(UiSource.rowProp(currency.type("Wallet"), "0", "total"), UiSource.prop("priceCoins"))`.
- The button text is not part of the package. Show the price and the amount with a `templateLabel` of your own on
  `EnergyProduct`.
