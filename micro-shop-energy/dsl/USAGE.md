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
  coins first unless the game overrides the wallet namespace's `currencyUsagePriority`; `WithdrawPaidCurrency` takes
  paid coins only.
- Declare `foundation-economy-currency` as a dependency too. `slot` is the wallet slot whose coins pay; the game
  shows the same slot with a `WalletHandler`.
- A refill above what the stamina can hold is cut off (`overflowedMaximum` when the stamina sets `useOverflow`, the
  player's maximum otherwise), and the player still pays the full price. To refuse such a purchase instead, give the
  product `maxValueBeforeRefill`: what the stamina can hold minus `recoveryValue`. GS2 then refuses the purchase while
  the stamina is above it, and nothing is charged. A product without it is sold at any stamina. A negative value, a
  refill larger than the stamina can hold, refuses every purchase.

## In the game

- Use the package's `EnergyProductBuyButton` (surface key `BuyButton`) for the purchase; do not write one. One press
  runs the product's `consumeActions` and the refill in one GS2 transaction: when GS2 refuses the charge (too few
  coins), nothing is refilled.
- Put the button below a handler of the product: an `EnergyProductListItemHandler` in the item prefab of an
  `EnergyProductListHandler`, or of an `EnergyProductListByEnergyHandler` below the `EnergyHandler` of the stamina it
  refills.
- Allow the button only while the player can pay, with an `interactable` on `EnergyProduct`, such as
  `UiCond.gte(UiSource.rowProp(currency.type("Wallet"), "0", "total"), UiSource.prop("priceCoins"))`. A purchase GS2
  refuses, for too few coins or a stamina above `maxValueBeforeRefill`, reaches the button's `OnFailed`.
  `maxValueBeforeRefill` is delivered to the game with the product, so the game can say why before the press.
- The button text is not part of the package. Show the price and the amount with a `templateLabel` of your own on
  `EnergyProduct`.
