# micro-shop-character-gacha

A gacha that draws characters of `foundation-economy-character`. A `Gacha` row is one gacha (a GS2 showcase display
item and lottery model); `GachaRarityRate` rows weight its rarities and `CharacterRate` rows weight the characters
within a rarity. The draw runs in GS2-Lottery namespace `CharacterGacha`.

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

## In the game

- Draw with the generated `Buy` method of the gacha's binder, or a button of your own that calls it.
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
  - The list keeps every draw until it is cleared: clear it before the first attempt of each draw.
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
