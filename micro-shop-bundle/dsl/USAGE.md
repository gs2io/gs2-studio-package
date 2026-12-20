# micro-shop-bundle

Bundles bought with real money, such as a starter pack, sold in the GS2-Showcase namespace `Bundle` (showcase `Bundle`).
Each `BundleProduct` row is one bundle, a display item of the showcase. Buying it verifies a store receipt of the row's
`storeProduct`, runs the row's `consumeActions`, and grants its `acquireActions`, all in one GS2 transaction: when
any of them is refused, the player gets nothing.

## In the DSL

- The package ships no bundle. For each bundle, author a `StoreProduct` row of `foundation-economy-currency` with the
  product IDs registered in App Store Connect and Play Console, and a `BundleProduct` row whose `storeProduct` is that
  row's id. Giving both rows the same id keeps them easy to match:

  ```ts
  instance(currency.type("StoreProduct"), "starter_pack", {
    [currency.propertyId("StoreProduct", "appleAppStoreProductId")]: "com.example.game.starter_pack",
    [currency.propertyId("StoreProduct", "googlePlayProductId")]: "starter_pack",
  }),
  instance(BundleProduct, "starter_pack", {
    storeProduct: "starter_pack",
    schedule: "launch_campaign",
    potions: 10,
    maxPurchases: 1,
  }),
  ```

  `BundleProduct` here is the game's overlay below, and `launch_campaign` a `Schedule` row of
  `foundation-economy-schedule`.
- The `StoreProduct` row is what GS2-Money2 verifies the receipt against, so a bundle without one cannot be bought.
  Set the store settings of `foundation-economy-currency`'s `CurrencyStore` row too (its usage notes say how).
- When the project also has `micro-shop-currency`, its overlay of `StoreProduct` asks every row for `count`, the
  bundle's row too: without it the currency shop cannot be deployed. Give the bundle's row `count: 0` and no `prices`
  (`[currencyShop.propertyId("StoreProduct", "count")]: 0`): the currency shop sells a product only at its prices, so it
  does not list the bundle's product.
- `acquireActions` are the contents and `consumeActions` the conditions of a purchase, such as a purchase limit. Fill
  them in an overlay of `BundleProduct` with `actionPropertyTransforms`; every row gets the transforms, and each row
  passes its own values through properties the overlay adds:

  ```ts
  const BundleProduct = defineOverlayDomainType("BundleProduct", bundle.overlay("BundleProduct"), {
    properties: {
      potions: PT.int32().required(),
      maxPurchases: PT.int32().required(),
    },
    actionPropertyTransforms: prop => [
      {
        targetProperty: "acquireActions",
        mode: "append",
        ...inventory.transformCall("AcquireItem", {
          itemName: { kind: "static", value: "potion" },
          count: prop("potions"),
        }),
      },
      {
        targetProperty: "consumeActions",
        mode: "append",
        ...limit.transformCall("CountUpUsageLimit", {
          limit: { kind: "static", value: "once" },
          counter: prop("id"),
          countUpValue: { kind: "static", value: 1 },
          maxValue: prop("maxPurchases"),
        }),
      },
    ],
  });
  ```

  - The purchase limit counts with `foundation-economy-limit`: one `UsageLimit` row (`once`, `resetType: "notReset"`)
    and one `UsageLimitCounter` row per bundle, with the bundle's id and `limit: "once"`. A `daily` or `weekly`
    `UsageLimit` makes the limit start over.
  - Contents of several kinds go in one transform of the game's package whose delegation outputs grant each kind, with a
    condition such as `gt 0` on each output, so that a row that sets no count for a kind does not get its output
    (`gs2-studio-dsl` reference, "Bundling several actions").
- The showcase needs at least one bundle: a showcase with no display item cannot be deployed, and the build says so.
- `schedule` is the sales period. Without one, the bundle is on sale at any time.

## In the game

- The package has no buy button. Buy with the generated `Buy(storeProductId, config)` of a `BundleProductBinder`
  (below a `BundleProductHandler` whose `_id` is the bundle's row id). `storeProductId` is the product ID of the store
  the game runs on (`appleAppStoreProductId` or `googlePlayProductId` of the `StoreProduct` row).
- The generated `Buy` always buys one bundle. GS2 refuses a purchase of two or more of a bundle in any case (a
  `BadRequestException`): it repeats the sales item's actions once per bundle, and one transaction may verify only one
  store receipt.
- `Buy` pays through Unity IAP (`com.unity.purchasing`), which the Unity project needs. To test without a store, call
  the generated `BuyWithFakeReceipt(config)` of the same binder while `CurrencyStore` accepts fake receipts
  (`foundation-economy-currency`'s usage notes); it needs io.gs2.bind 2026.12.1 or later.
- The store takes the payment before GS2 sees the purchase, so a purchase GS2 refuses (a reached limit, a period that
  has ended) leaves the player charged with nothing granted. Offer a bundle only while it can be bought: hide it once
  its limit's counter has reached the maximum (`UsageLimitCounterHandler` of `foundation-economy-limit`) and outside
  its schedule (`ScheduleHandler` of `foundation-economy-schedule`).

## Purchases paid just before the end of a sales period

GS2 checks the sales period when the purchase reaches it, not when the player paid. A payment that completes late, such
as one waiting for a parent's approval (Ask to Buy) or a deferred payment, can reach GS2 after the period has ended,
and GS2 then refuses it (a `NotFoundException`, `showcase.displayItem.displayItem.error.notFound`) although the store
has charged. To accept such purchases for a while after the end, keep two ends: the end the player sees, and a later
end GS2 sells until.

1. Author the end the player sees as a `Schedule` row of its own (such as `launch_campaign`), and point a property of
   your overlay at it (such as `displaySchedule: PT.ref(schedule.type("Schedule")).assetDelivery()`). The game offers
   the bundle only within that schedule, read with a `ScheduleHandler`.
2. Author a second `Schedule` row that ends that much later (such as `launch_campaign_grace`) and set it as the row's
   `schedule`, so GS2 still finds the bundle during the grace. With no `schedule`, GS2 sells it at any time and the
   script alone decides.
3. Write a GS2-Script script in the game's package (a `GS2.script.Namespace` and its `GS2.script.Script` resource) that
   permits a purchase whose payment time is before the end the player sees, and set its GRN on the package's one
   `BundleShop` row:
   `overlayInstance(bundle.type("BundleShop"), "bundleshop", { overrides: { buyScriptId: scriptGrn("Game", "BundleBuy") } })`.
   Write that end into the script from the same value the `launch_campaign` row uses (build the script's text in the
   DSL from one constant), so the game and the script compare the same time. GS2 runs the script before every purchase
   of the shop, so it also decides the purchases of the other bundles: permit those as they are. The shop's namespace
   is made from the `bundleshop` row: do not suppress it, or the shop is not deployed.

What the script reads:

- `args.displayItem.displayItemId` is the bundle's row id, `args.quantity` the number bought (always 1 from the
  generated `Buy`), and `args.config` the list of `{ key, value }` entries the purchase sends. It sets
  `result = { permit = <true or false> }`.
- The entry whose `key` is `receipt` holds the Unity IAP receipt, a JSON text with `Store`, `TransactionID` and
  `Payload`:
  - App Store (`Store` is `AppleAppStore`): with Unity IAP 5 or later, when the purchase has a StoreKit 2 signed
    transaction, `Payload` is that JWS, whose payload holds the payment time in `purchaseDate`. Otherwise `Payload` is
    the older app receipt, which holds no time the script can read.
  - Google Play (`Store` is `GooglePlay`): `Payload` is a JSON text whose `json` member is the purchase, with the
    payment time in `purchaseTime`.
  - `BuyWithFakeReceipt` sends `{"Payload":"ThisIsFakeReceiptData","Store":"fake",...}`, with no time.
  - Both times are in milliseconds.
- For a receipt with no readable time, decide by the current time instead: permit it only before the end the player
  sees. Such a purchase gets no grace.

The script need not check the receipt's signature: GS2-Money2 verifies the same receipt in the same purchase, so a
receipt with a changed time fails the whole purchase. The package ships no such script.
