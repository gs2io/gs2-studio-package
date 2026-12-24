# foundation-economy-character-dictionary

A collection book of `foundation-economy-character`'s characters. Its overlay of `Character` adds `acquired` (whether
the player has registered the character) and `acquiredAt`, read from the GS2-Dictionary namespace
`CharacterDictionary`; an entry's name is the character's row id.

## In the DSL

- A character enters the book only through the transform `MarkCharacterDictionary`. `foundation-economy-character`'s
  `AcquireCharacter` gives the character and does not register it. `micro-shop-character-gacha`'s draws do both, so a
  character drawn from the gacha is registered; a character given another way, such as a quest reward or an exchange,
  is not unless the same action list also runs `MarkCharacterDictionary` with the same `character`.
- To give and register a character from one property (a quest's `completeAcquireActions`, say), attach both transforms
  to it as the `calls` of one entry:
  `calls: [character.transformCall("AcquireCharacter", { ... }), dictionary.transformCall("MarkCharacterDictionary", { ... })]`
  ("Several calls on one property" in the REFERENCE.md of `gs2-studio-dsl`; GS2 Studio 2026.12.38 or later).

## In the game

- To list every character with whether the player has it, use a `CharacterListHandler` whose `_axis` is
  `InventoryCharacterMaster` (every character the inventory defines). Each row reads its dictionary entry, so
  `acquired`, `acquiredAt` and the UI items on them (`CharacterAcquiredActiveToggle`, `CharacterAcquiredLabel`, ...) show the player's
  state, and the rows carry the character's `sort`. The list is in `sort` order from `foundation-economy-character`
  0.0.6 on, whose `Character` type sorts by `sort`; an overlay replaces that order only with a `sort` other than id
  ascending. An entry the
  player has not registered reads as `acquired` false.
- A `DictionaryCharacterDictionaryMaster` list also reads each row's entry, but its rows do not carry `sort`: a list
  sorted by `sort` falls back to row id order there. Prefer `InventoryCharacterMaster` for the collection book.
- To list only the characters the player has registered, use a `CharacterListHandler` whose `_axis` is
  `DictionaryCharacterDictionaryUser`. Its rows come from the player's dictionary entries, which do not carry a
  character's `propertyId`, so values read by `propertyId` (level, experience, grade) stay unloaded there; show them
  from a list of the characters the player owns (`InventoryCharacterUser`) instead.
- `CharacterNameLabel` (surface key `NameLabel`) shows the character's row id, such as `knight`: the package's
  `Character` has no display name. To show a name, add a property for it on `Character` in the game's own package
  and a label of its own on it, under another class name such as `DisplayNameLabel`. Code generation writes one file
  per class name on the type, and `dsl build` warns about a `NameLabel` of your own either way: when you overlay
  `Character` from this package's surface it replaces this one; otherwise, as its code differs, `project check` and
  `codegen unity` fail (REFERENCE.md "Which surface to overlay from").
- To call GS2-Dictionary from your own code, use the namespace name `CharacterDictionary`, for example
  `gs2.Dictionary.Namespace("CharacterDictionary").Me(gameSession).EntriesAsync()` for the entries the player has.
