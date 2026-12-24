# micro-shop-character-gacha

A gacha that draws characters of `foundation-economy-character`. A `Gacha` row is one gacha (a GS2 showcase display
item and lottery model); `GachaRarityRate` rows weight its rarities and `CharacterRate` rows weight the characters
within a rarity. The draw runs in GS2-Lottery namespace `CharacterGacha`. A `GachaOffer` row sells a gacha another way,
such as ten draws at once with a guaranteed draw, a daily discount or a ticket; a `GachaPool` row is a draw no display
item sells by itself, for those guaranteed draws.

## In the DSL

- The package ships no gacha. Author the `GachaRarity` rows, a `Gacha` row, one `GachaRarityRate` row per rarity of
  the gacha and one `CharacterRate` row per character of a rarity.
- A gacha with no rarities to tell apart still has one: author one `GachaRarity` row (such as `common`), one
  `GachaRarityRate` row for it (`<gacha>.common`, `weight` 1) and every character's `CharacterRate` row in it
  (`common.<character>`). The draw then always picks that rarity, and the characters' `weight`s alone decide which
  character comes.
- A draw costs what the gacha's `consumeActions` consume. To charge coins, append
  `foundation-economy-currency`'s `WithdrawCurrency` in an overlay of `Gacha`.
- `drawAcquireActions` run once per draw, after the gacha's draw and in the same GS2 transaction, for example
  `micro-economy-mission`'s `IncreaseMissionCounter` to count draws for a mission, or a bonus item. Append them in an
  overlay of `Gacha` with `actionPropertyTransforms` (`targetProperty: gacha.propertyId("Gacha",
  "drawAcquireActions")`); a gacha that leaves the property empty runs only the draw. A draw of several at once
  (`Buy` with a `quantity` above 1) runs them that many times.
- Each drawn character is also registered in `foundation-economy-character-dictionary`'s book: the draw runs
  `MarkCharacterDictionary` with `AcquireCharacter`.

### Selling a gacha in more ways

- A `Gacha` row is sold by itself: one purchase is one draw for its `consumeActions`. Each `GachaOffer` row sells a
  gacha once more, as one more display item of the same showcase `Showcase`. One purchase of an offer draws its `gacha`
  `drawCount` times, then its `guaranteedPool` `guaranteedCount` times, then grants the offer's own `acquireActions`,
  for the offer's own `consumeActions`, all in one GS2 transaction. `schedule` limits when the offer is sold; an offer
  without one is sold at any time, whatever the gacha's own `schedule`.
- An offer runs neither the gacha's `consumeActions` nor its `drawAcquireActions`: GS2 cannot repeat an action list
  per draw inside one purchase. Give the offer's totals in its `acquireActions` instead, such as 10 pity points or a
  mission counter raised by 10 for ten draws. The gacha bought by itself still runs its `drawAcquireActions` per draw.
- A guaranteed draw comes from a `GachaPool` row, such as `rare_or_above`. Author the pool row and one
  `GachaPoolRarityRate` row per rarity it draws, `<pool>.<rarity>` (such as `rare_or_above.rare`), with `pool`,
  `rarity` and `weight`. The pool draws a rarity by those weights, then a character of it by the same `CharacterRate`
  rows as every gacha. No display item sells a pool by itself. An offer without `guaranteedPool` has no guaranteed draw.
- Ids: an offer's id is its display item's id in the same showcase as the `Gacha` rows, and a pool's id names a
  lottery and a prize table in the same namespace as the `Gacha` and `GachaRarity` rows. Use ids no other row of those
  types uses (such as `standard_10` for the ten draws of `standard`): the deploy refuses two rows with one id there.
- Fill an offer's `consumeActions` and `acquireActions` in an overlay of `GachaOffer` with `actionPropertyTransforms`.
  One overlay attaches one transform to each list, so the costs of the different offers go in one transform of the
  game's package whose outputs each have a condition (`gs2-studio-dsl` reference, "Bundling several actions"); with GS2
  Studio 2026.12.38 or later, the entry's `calls` do the same without one ("Several calls on one property"). This game
  sells `standard` for 10 coins a draw by itself, and adds ten draws with one rare or above guaranteed, a daily discount
  and a ticket; every draw gives a pity point:

  ```ts
  const ref = (packageId: string, transformId: string) => ({ transformPackageId: packageId, transformId });
  const param = (sourceParameter: string) => ({ kind: "parameter" as const, sourceParameter });

  const OfferCost = defineActionTransform("OfferCost", {
    category: "consume",
    parameters: {
      coins: { type: PT.int32(), required: false },
      ticket: { type: PT.ref(inventory.type("Item")), required: false },
      dailyCounter: { type: PT.ref(limit.type("UsageLimitCounter")), required: false },
    },
    outputs: [
      {
        kind: "delegation",
        target: ref(currency.packageId, currency.transformId("WithdrawCurrency")),
        conditions: [{ sourceParameter: "coins", operator: "gt", value: 0 }],
        arguments: { slot: { kind: "static", value: 0 }, count: param("coins") },
      },
      {
        kind: "delegation",
        target: ref(inventory.packageId, inventory.transformId("ConsumeItem")),
        conditions: [{ sourceParameter: "ticket", operator: "neq", value: "" }],
        arguments: { itemName: param("ticket"), count: { kind: "static", value: 1 } },
      },
      {
        kind: "delegation",
        target: ref(limit.packageId, limit.transformId("CountUpUsageLimit")),
        conditions: [{ sourceParameter: "dailyCounter", operator: "neq", value: "" }],
        arguments: {
          limit: { kind: "static", value: "daily" },
          counter: param("dailyCounter"),
          countUpValue: { kind: "static", value: 1 },
          maxValue: { kind: "static", value: 1 },
        },
      },
    ],
  });

  const GachaOffer = defineOverlayDomainType("GachaOffer", gacha.overlay("GachaOffer"), {
    properties: {
      coins: PT.int32(),
      ticket: PT.ref(inventory.type("Item")),
      dailyCounter: PT.ref(limit.type("UsageLimitCounter")),
      pityPoints: PT.int32().required(),
    },
    actionPropertyTransforms: prop => [
      {
        targetProperty: "consumeActions",
        mode: "append",
        transform: OfferCost,
        arguments: [
          { parameterName: "coins", source: prop("coins") },
          { parameterName: "ticket", source: prop("ticket") },
          { parameterName: "dailyCounter", source: prop("dailyCounter") },
        ],
      },
      {
        targetProperty: "acquireActions",
        mode: "append",
        ...inventory.transformCall("AcquireItem", {
          itemName: { kind: "static", value: "pity_point" },
          count: prop("pityPoints"),
        }),
      },
    ],
  });
  ```

  Register `OfferCost` in `actionTransforms` and the overlay in `domainTypes`, then author the pool and the offers. The
  daily discount needs a `UsageLimit` row `daily` and a `UsageLimitCounter` row for the offer:

  ```ts
  instance(limit.type("UsageLimit"), "daily", { resetType: "daily", resetHour: 0 }),
  instance(limit.type("UsageLimitCounter"), "standard_daily", { limit: "daily" }),
  instance(gacha.type("GachaPool"), "rare_or_above", {}),
  instance(gacha.type("GachaPoolRarityRate"), "rare_or_above.rare", {
    [gacha.propertyId("GachaPoolRarityRate", "pool")]: "rare_or_above",
    [gacha.propertyId("GachaPoolRarityRate", "rarity")]: "rare",
    [gacha.propertyId("GachaPoolRarityRate", "weight")]: 1,
  }),
  instance(GachaOffer, "standard_10", {
    gacha: "standard", drawCount: 9, guaranteedPool: "rare_or_above", guaranteedCount: 1,
    coins: 90, pityPoints: 10,
  }),
  instance(GachaOffer, "standard_daily", {
    gacha: "standard", drawCount: 1, coins: 5, dailyCounter: "standard_daily", pityPoints: 1,
  }),
  instance(GachaOffer, "standard_ticket", { gacha: "standard", drawCount: 1, ticket: "gacha_ticket", pityPoints: 1 }),
  ```

- Pay for offers with in-game currency (`WithdrawCurrency` with `paidOnly: true` for paid currency only). Sell for
  real money with `micro-shop-bundle`, whose packs can grant currency.
- `DrawGacha` and `DrawGachaPool` are the draws an offer runs.

### Pity

- Give a pity point with each draw: `AcquireItem` of an item such as `pity_point` in the gacha's `drawAcquireActions`
  (the gacha bought by itself), and the offer's total in its `acquireActions`.
- Trade the points with `micro-shop-exchange`: one `ExchangeRate` row per character the points buy, costing the points
  and granting the character (its usage notes show the row).

## In the game

- Draw with the generated `Buy` method of the gacha's binder, or a button of your own that calls it. Buy an offer with
  `Buy()` of its `GachaOfferBinder` (below a `GachaOfferHandler` whose `_id` is the offer's row id): one call is one
  purchase, and `drawCount` says how many draws it gives.
- Offers share the showcase's display items with the gachas, and pools share the namespace's lotteries. An offer's
  sales item carries the fixed `metadata` `gachaOffer` and a pool's lottery `gachaPool`, and code generated by GS2 Studio
  2026.12.28 or later lists only the rows of its own type by them: `GachaListHandler` and `ScheduleBinder`'s
  `GetGachas()` list gachas, `GachaOfferListHandler` offers and `GachaPoolListHandler` pools. Code generated by an
  earlier Studio mixes them. Deploy this version's master data before running code generated from it: offers and pools
  an earlier version deployed carry no such metadata, so their lists leave them out, and the gacha lists show them,
  until the deploy replaces them. A gacha's own metadata stays free, so an overlay may give `Gacha` a composite key; give
  none to `GachaOffer` or `GachaPool`, whose metadata is taken. A gacha's offers come right from `GetGachaOffers()` of its `GachaBinder`
  (or `GachaOfferListByGachaHandler`): it lists only the offers whose `gacha` is that gacha. Show each gacha with a
  `GachaHandler` whose `_id` the game sets, and its offers through `GetGachaOffers()`; a pool needs no handler.
- `Buy` returns nothing. To show what was drawn, read the drawn prizes the GS2 SDK keeps for the lottery namespace:

  ```csharp
  var duplicationAvoider = System.Guid.NewGuid().ToString(); // one key for this draw and every retry of it
  gs2.Lottery.ClearDrawnResult("CharacterGacha");              // before the first attempt only
  await gachaHandler.Binder!.Buy(quantity: 1, duplicationAvoider: duplicationAvoider);
  await foreach (var prize in gs2.Lottery.Namespace("CharacterGacha").DrawnPrizesAsync())
  {
      // prize.PrizeId is the CharacterRate row id of the drawn character, such as "rare.mage".
  }
  gs2.Lottery.ClearDrawnResult("CharacterGacha");
  ```

  - `gs2` is `Gs2.Unity.Util.Gs2ClientHolder.Instance.Gs2`; `gachaHandler` is a `GachaHandler` whose `_id` is the
    gacha's row id.
  - Pass the lottery namespace `CharacterGacha`; no session is needed to read.
  - The list keeps every draw until it is cleared: clear it before the first attempt of each draw. An offer's purchase
    adds all its draws, the guaranteed ones too.
  - A draw that failed with its result unknown (`RecommendRetry` true) is sent again with the same `duplicationAvoider`
    (the Unity guide's "When an action fails"). Do not clear the list before such a retry: for 3 minutes after the SDK
    first puts a transaction's prizes in the list, it does not put them in again when a retry returns them, so a list
    cleared before the retry stays empty. A retry sent more than 3 minutes after the prizes were first put in puts them
    in again: clear the list before such a retry.
  - `PrizeId` is the `CharacterRate` row id, whose `character` is the drawn kind. Each prize's `AcquireActions` are the
    grants GS2 ran for it.
  - To name the drawn character, read its kind's id with `CharacterRateOverlayLoader.Active?.Get(prize.PrizeId)?.Character.Value` (null when no asset
    holds the row).
    The kind's name comes from the game's `Character` rows: give the `Character` type an `assetDelivery` property for
    it in the game's DSL, and read it with `CharacterOverlayLoader.Active?.Get(kind)` (the Unity guide's overlay
    entries). A `CharacterHandler` reads an owned character, so it cannot name a kind the player has not received yet.
  - Without UniTask (`GS2_ENABLE_UNITASK`), read `DrawnPrizes()` instead of `DrawnPrizesAsync()`.
