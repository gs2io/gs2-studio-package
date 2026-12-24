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
  - Contents of several kinds are the `calls` of the one `acquireActions` entry, each with a `when` such as
    `{ property: "potions", operator: "gt", value: 0 }`, so that a row that sets no count for a kind does not get it
    (`gs2-studio-dsl` reference, "Several calls on one property"; GS2 Studio 2026.12.38 or later).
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
end GS2 sells until. It takes two `Schedule` rows of `foundation-economy-schedule` and no script:

1. Author the period the player sees (such as `launch_campaign`), and point a property of your overlay at it, such as
   `displaySchedule: PT.ref(schedule.type("Schedule")).assetDelivery()`. The game offers the bundle only within that
   schedule, read with a `ScheduleHandler`.
2. Author a second row that ends later by the grace (such as `launch_campaign_grace`), and set it as the bundle's
   `schedule`, which GS2 sells by.

- For a period that is the same for every player, both rows are `scheduleType: "absolute"`.
- For a period of each player's own, such as three days from finishing the tutorial, both rows are
  `scheduleType: "relative"`, each with its own `trigger`. Fire both triggers with `PullTrigger` in the same
  transaction, the second with the longer `ttlSeconds`. GS2 checks the period of the player who buys. Fire them from
  something a player can do only once: firing a trigger again starts its period over.
- During the grace, GS2 also sells to a modified client that pays after the end the player sees. It pays the full
  price, so keep the grace as short as late payments need, and count purchases with a limit as usual.

Do not decide by the payment time in the receipt. The shop's `buyScriptId` can run a script before each purchase, and
the script gets the receipt in `args.config`, but it runs before GS2-Money2 verifies the receipt, so nothing the script
reads there is verified.
