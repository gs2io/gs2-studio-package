# foundation-economy-collection

Collectibles a player owns one of per kind, such as cards or characters in a collection book: a duplicate turns into
pieces of its kind. Each `CollectionItem` row is one kind; its id is the GS2 item name. GS2-Inventory keeps them in
the namespace `Collection`: the kinds owned in the inventory `Collection`, one stack of one per kind, and the pieces in
the simple inventory `CollectionPiece`. A GS2-Script of the namespace `CollectionScript` turns duplicates into pieces.

`foundation-economy-character` lets a player own any number of the same character, each with its own level. Use this
package when a player owns at most one of each kind.

## In the DSL

- The package ships no kind. Author a `CollectionItem` row per kind, such as
  `instance(collection.type("CollectionItem"), "card1", { sort: 1, piecesPerDuplicate: "5" })`, or an overlay of
  `CollectionItem` when you add properties to it (a name, a rarity). GS2 refuses an inventory with no item, so deploy
  stops until one exists. An inventory holds at most 1000 kinds.
- `piecesPerDuplicate` is the pieces given for each duplicate. It is text, as GS2 keeps it in the item model's metadata
  for the script to read: write a whole number of 1 or more, such as `"5"`. Acquiring a duplicate of a kind with any
  other value fails, and the whole transaction with it.
- Give a kind with the transform `AcquireCollectionItem`, such as the prize of a gacha or the reward of a mission. Of
  its `count`, the player keeps one when they do not own the kind yet, and every other one turns into
  `piecesPerDuplicate` pieces of the kind: a `count` of 2 for a kind not owned yet gives the kind and 5 pieces. The
  pieces are given in the same transaction, so when the purchase or exchange that gives the kind is refused, they are
  taken back with it.
- A transaction that gives the same kind more than once, such as ten draws with a duplicate, needs the namespace that
  issues it to run its actions one at a time, as `transactionSettingV2()` does unless `enableParallelExecution` is set.
  Run in parallel, every acquisition reads what the player owned before the transaction, so each keeps one of the kind
  and they write the same stack.
- Spend pieces with `ConsumeCollectionPieces`; GS2 refuses to spend more than the player owns, and the whole transaction
  fails. To require them without spending them, put `VerifyCollectionPieces` (at least `count` pieces) in an action
  list of verify actions, and `VerifyCollectionItemOwned` to require that the player owns the kind.
- `VerifyCollectionItemOwned` grows with the count of the exchange or purchase it is in, and a player owns at most one of
  a kind, so it also refuses a count other than 1. Put it where a count of 1 is wanted anyway, such as an upgrade; leave
  it out of an exchange the player makes several times at once.
- The names `Collection` (GS2-Inventory) and `CollectionScript` (GS2-Script) are the package's: give no namespace of
  your own those names.

## Upgrading a kind with its pieces

The package has no type for an upgrade (a limit break, an awakening). Make one an exchange that checks, spends and
gives: an `ExchangeRate` row of `micro-shop-exchange`, or a GS2-Exchange rate model of your own package.

- `verifyActions`: `VerifyCollectionItemOwned`, so that pieces of a kind the player does not own cannot be spent, and
  the exchange's count is 1.
- `consumeActions`: `ConsumeCollectionPieces` with the cost.
- `acquireActions`: what the upgrade gives.

GS2 runs every check before anything is spent, and refuses the whole exchange when a check fails. The game cannot keep
the count at 1 by itself: a modified client sends any count it likes, and the other checks do not grow with it, so
without `VerifyCollectionItemOwned` an exchange of 3 spends and gives three upgrades for the checks of one.

An upgrade in steps, such as an awakening from step 0 to 3, keeps each kind's step as an item of
`foundation-economy-inventory`: an `Item` row per kind, such as `card1.step`, whose count is the step. Make one exchange
per kind and step, such as `card1.step1` for the upgrade from step 1 to 2:

- `verifyActions`: `VerifyCollectionItemOwned` of `card1`, `VerifyItemCountReached` of `card1.step` with `count` 1,
  and `VerifyItemCountBelow` of `card1.step` with `count` 2, so that it passes only at step 1 exactly. The upgrade
  from step 0 needs only `VerifyItemCountBelow` with `count` 1.
- `consumeActions`: `ConsumeCollectionPieces` of `card1` with the step's cost.
- `acquireActions`: `AcquireItem` of `card1.step` with `count` 1.

`VerifyCollectionItemOwned` keeps each exchange to one step: without it, an exchange of 2 at step 1 passes the step
checks once and raises two steps. Write no exchange from the last step, so that the step stops there.

## In the game

- Place a `CollectionItemHandler` whose Inspector field `_id` is the row id. It reads the player's `owned`,
  `propertyId` and `pieces` of the kind by its id alone (code generated by GS2 Studio 2026.12.29 or later; with earlier
  releases it loads nothing until a script passes the item's GS2 keys, its item set's name included, with `SetSdkKeys`).
- For a collection book, use a `CollectionItemListHandler` whose `_axis` is `InventoryCollection_ItemModelMaster`: every
  kind, in `sort` order, each with the player's `owned`, `propertyId` and `pieces` (code generated by GS2 Studio
  2026.12.29 or later; earlier releases leave them unset there). A kind the player has never owned shows `owned` empty
  and 0 pieces. `InventoryCollection_ItemSetUser` lists only the kinds the player owns, with `owned` and `propertyId`
  but not `pieces`.
- `owned` is 1 while the player owns the kind and empty otherwise; `pieces` is the pieces of the kind.
- `propertyId` is the owned kind's GS2-Inventory item set GRN, empty while the player does not own it. Use it where
  the game points at the owned item, such as a formation.
