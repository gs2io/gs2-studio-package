# foundation-economy-inventory

Items a player owns, counted per kind, in one GS2 simple inventory. Each `Item` row is a kind of item; its id is the
GS2 item name.

## In the DSL

- The package ships no item. Author at least one `Item` row, such as `instance(inventory.type("Item"), "potion", {})`,
  or an overlay of `Item` when you add properties to it (a display name, a price): GS2 refuses an inventory with no
  item, and the build stops with an error until one exists.
- Give items with the transform `AcquireItem` and spend them with `ConsumeItem`; their `itemName` is the row id. GS2
  refuses to consume more than the player owns, and the whole transaction fails.

## In the game

- Place an `ItemHandler` whose Inspector field `_id` is the row id, and put the package's items below it:
  `ItemStockLabel` shows `{id} x{count}`, `ItemCountValue` the count alone, and `ItemOwnedInteractable` enables its
  target while the player owns at least one.
