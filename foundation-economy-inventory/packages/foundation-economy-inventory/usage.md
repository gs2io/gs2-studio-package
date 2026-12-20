# foundation-economy-inventory

Items a player owns, counted per kind, in one GS2 simple inventory. Each `Item` row is a kind of item; its id is the
GS2 item name.

## In the DSL

- The package ships no item. Author at least one `Item` row, such as `instance(inventory.type("Item"), "potion", {})`,
  or an overlay of `Item` when you add properties to it (a display name, a price): GS2 refuses an inventory with no
  item, and the build stops with an error until one exists.
- Give items with the transform `AcquireItem` and spend them with `ConsumeItem`; their `itemName` is the row id. GS2
  refuses to consume more than the player owns, and the whole transaction fails.
- To require a count without spending it, put a verify transform in an action list of verify actions, such as the
  `verifyActions` of a GS2-Exchange rate model in your own package or of a `micro-economy-character-grade`
  `CharacterGradePromotion` row: `VerifyItemCountReached` passes while the player owns at least `count` of
  `itemName`, and `VerifyItemCountBelow` while the player owns fewer than `count`. An item never owned counts as 0.
  GS2 refuses the whole transaction when a check fails, before anything is spent. The count does not grow with the
  exchange's count: an exchange of 3 still checks `count` as given.
- For a button that uses an item (consume it, gain something) or buys one (pay, gain the item), give `Item` a
  GS2-Exchange rate model in your own package, with `ConsumeItem` or the price in its `consumeActions` and the gain
  or `AcquireItem` in its `acquireActions`, and a delegated action `Gs2Exchange:RateModel.Exchange` that a button
  calls: see "Delegated actions" and "Passing a row's values to a dependency's rate model" (`example-item-sample`) in
  the REFERENCE.md of `gs2-studio-dsl`. Set `transactionSettingV2()` on the exchange namespace, so that GS2 runs both
  sides or neither. A rate model mounted on `Item` and named by the row id is one per item, and GS2 keeps one rate
  model per name in a namespace, so put the use rate models and the buy rate models in two exchange namespaces.

## In the game

- Place an `ItemHandler` whose Inspector field `_id` is the row id, and put the package's items below it:
  `ItemStockLabel` shows `{id} x{count}`, `ItemCountValue` the count alone, and `ItemOwnedInteractable` enables its
  target while the player owns at least one.
