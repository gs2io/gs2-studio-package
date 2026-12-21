# micro-shop-prize-gacha

A gacha whose prizes give whatever the game decides: a character, a collection card, an item, or several of them. A
`PrizeGacha` row is a draw table: its `PrizeGachaRarityRate` rows weight the rarities, and the `PrizeGachaPrize` rows of
a rarity weight its prizes. What a prize gives is its `acquireActions`. A draw table is never sold by itself: each
`PrizeGachaOffer` row sells draws of one, such as one draw, ten draws with one guaranteed SR or above, a daily
discount or a ticket. The draws run in the GS2-Lottery namespace `PrizeGacha`, and the offers are display items of
the showcase `Showcase` of the GS2-Showcase namespace `PrizeGacha`.

`micro-shop-character-gacha` draws the characters of `foundation-economy-character` and sells each of its gachas by
itself too. Use this package for any other prize.

## In the DSL

- The package ships no gacha. Author:
  - the `PrizeGachaRarity` rows, such as `common` and `ssr`;
  - one `PrizeGachaPrize` row per prize, with its `rarity` and `weight`;
  - a `PrizeGacha` row per draw table, such as `standard`, and one `PrizeGachaRarityRate` row per rarity it draws,
    `<gacha>.<rarity>` (such as `standard.ssr`), with `gacha`, `rarity` and `weight`;
  - one `PrizeGachaOffer` row per way to sell it, with `gacha`, `drawCount` and its cost in `consumeActions`.
- A draw picks a rarity by the table's rates, then a prize of that rarity by the prizes' `weight`s. A table with no
  rarities to tell apart still has one rarity (such as `common`, `weight` 1) with every prize in it.
- Give the prizes their contents in an overlay of `PrizeGachaPrize`: a property that names what the prize gives, and a
  transform appended to `acquireActions` that gives it. For the cards of `foundation-economy-collection`:

  ```ts
  const PrizeGachaPrize = defineOverlayDomainType("PrizeGachaPrize", gacha.overlay("PrizeGachaPrize"), {
    properties: { card: PT.ref(collection.type("CollectionItem")).assetDelivery().required() },
    actionPropertyTransforms: prop => [
      {
        targetProperty: "acquireActions",
        mode: "append",
        ...collection.transformCall("AcquireCollectionItem", {
          itemName: prop("card"),
          count: { kind: "static", value: 1 },
        }),
      },
    ],
  });
  ```

  and rows such as `instance(PrizeGachaPrize, "ssr.card1", { rarity: "ssr", weight: 1, card: "card1" })`.
- The overlay attaches one transform to `acquireActions`, and every prize gets it. For prizes of different kinds (a
  card or an item), give the overlay one property per kind and bundle the grants in one transform of the game's
  package whose outputs each have a condition, so that each prize runs only the grant whose property it fills
  (`gs2-studio-dsl` reference, "Bundling several actions"). `.assetDelivery()` on the property lets the game show the
  prize and name what was drawn (see "In the game").
- Ids: a `PrizeGacha` row and a `PrizeGachaRarity` row each name a prize table of the same lottery namespace, so no
  draw table may share an id with a rarity: the deploy refuses two prize tables of one name.
- The namespace runs a purchase's actions one at a time (`transactionSettingV2()`), so ten draws that give the same
  collection card twice keep one card and turn the other into pieces, as `foundation-economy-collection` requires.
- The names `PrizeGacha` (GS2-Lottery and GS2-Showcase) are the package's: give no namespace of your own those names.

### Offers

- One purchase of an offer draws its `gacha` `drawCount` times, then its `guaranteedGacha` `guaranteedCount` times,
  then grants the offer's own `acquireActions`, for the offer's `consumeActions`, all in one GS2 transaction.
  `schedule` limits when the offer is sold; an offer without one is sold at any time.
- An offer whose `consumeActions` stay empty is free: every offer needs a cost (coins, a ticket) or a limit.
- A guaranteed draw is a `PrizeGacha` row of its own, such as `ssr_or_above` with rates for `sr` and `ssr` only. No
  offer sells it alone unless an offer names it as its `gacha`. An offer without a guaranteed draw leaves
  `guaranteedGacha` empty; one whose `guaranteedCount` is 0 has none either.
- Fill the offers' `consumeActions` and `acquireActions` in an overlay of `PrizeGachaOffer` with
  `actionPropertyTransforms`. One overlay attaches one transform to each list, so the costs of the different offers
  (coins, a ticket, a daily limit) go in one transform of the game's package whose outputs each have a condition, as
  `micro-shop-character-gacha`'s usage notes show for its `GachaOffer`; the same overlay fits `PrizeGachaOffer`.
- Give the offer's totals in its `acquireActions`, such as 10 pity points or a mission counter raised by 10 for ten
  draws.
- Pay for offers with in-game currency (`WithdrawCurrency` with `paidOnly: true` for paid currency only). Sell for real
  money with `micro-shop-bundle`, whose packs can grant currency.
- `DrawPrizeGacha` (`gacha`, `count`) is the draw an offer runs.

### Pity

- Give pity points with each purchase: `AcquireItem` of `foundation-economy-inventory` with an item such as
  `pity_point` in the offer's `acquireActions`, as many as its draws.
- Trade the points with `micro-shop-exchange`: one `ExchangeRate` row per prize the points buy, costing the points and
  granting the prize.

## In the game

- Buy an offer with `Buy()` of its `PrizeGachaOfferBinder`, below a `PrizeGachaOfferHandler` whose `_id` is the
  offer's row id, or with a button of your own that calls it. One call is one purchase; `drawCount` says how many
  draws it gives. The offers of a draw table come from `GetPrizeGachaOffersByGacha()` of its `PrizeGachaBinder` (or a
  `PrizeGachaOfferListByGachaHandler` below its `PrizeGachaHandler`).
- `Buy` returns nothing. To show what was drawn, read the drawn prizes the GS2 SDK keeps for the lottery namespace:

  ```csharp
  var duplicationAvoider = System.Guid.NewGuid().ToString(); // one key for this purchase and every retry of it
  gs2.Lottery.ClearDrawnResult("PrizeGacha");                  // before the first attempt only
  await offerHandler.Binder!.Buy(duplicationAvoider: duplicationAvoider);
  await foreach (var prize in gs2.Lottery.Namespace("PrizeGacha").DrawnPrizesAsync())
  {
      // prize.PrizeId is the PrizeGachaPrize row id of the drawn prize, such as "ssr.card1".
  }
  gs2.Lottery.ClearDrawnResult("PrizeGacha");
  ```

  - `gs2` is `Gs2.Unity.Util.Gs2ClientHolder.Instance.Gs2`; `offerHandler` is a `PrizeGachaOfferHandler` whose `_id`
    is the offer's row id. No session is needed to read.
  - The list keeps every draw until it is cleared: clear it before the first attempt of each purchase. A purchase
    adds all its draws, the guaranteed ones too.
  - A purchase that failed with its result unknown (`RecommendRetry` true) is sent again with the same
    `duplicationAvoider`. Do not clear the list before such a retry: for 3 minutes after the SDK first puts a
    transaction's prizes in the list, it does not put them in again when a retry returns them. A retry sent more than
    3 minutes after the prizes were first put in puts them in again: clear the list before such a retry.
  - To name the drawn prize, read the overlay's property of the prize row, such as
    `PrizeGachaPrizeOverlayLoader.Active?.Get(prize.PrizeId)?.Card.Value` for the overlay above (null when no asset
    holds the row; the property must be `.assetDelivery()`).
  - Without UniTask (`GS2_ENABLE_UNITASK`), read `DrawnPrizes()` instead of `DrawnPrizesAsync()`.
