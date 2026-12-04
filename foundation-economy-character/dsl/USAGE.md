# foundation-economy-character

Characters a player owns, with a level and experience. A `Character` row is a kind of character (a GS2 item model);
each character a player owns is one item set of that kind, and its `propertyId` is that item set's GRN.
`CharacterExperience` holds the level table and `CharacterCollection` how many characters a player can own.

## In the DSL

- The package ships no character. Author the `CharacterExperience` and `CharacterCollection` rows and one `Character`
  row per kind. Read `threshold`'s description before you fill it: its first element is level 2's.
- `defaultLevelCap` is the level cap a character gets when it is created. Changing it does not reach the characters
  players already have: raise theirs with `IncreaseCharacterLevelCap` (with `micro-economy-character-grade`,
  `ApplyCharacterGradeRankCap`).
- Give a character with `AcquireCharacter`. Experience, the level cap and the level shown all live under the
  character's `propertyId` with `:level` appended: pass `#{propertyId}:level` as the `propertyId` of
  `AcquireCharacterExperience`, `IncreaseCharacterLevelCap` and `VerifyCharacterLevelReached`, and have the game send
  the character's `propertyId` in the action's `config` (key `propertyId`). That `propertyId` parameter is a string,
  not a reference to a `Character` row.
- Experience past the level cap is thrown away: `AcquireCharacterExperience` still succeeds, so an exchange that sells
  experience for coins takes the coins from a character at its cap. GS2 has no check for it, so stop it in the game:
  make that button interactable only below the cap, `UiCond.lt(UiSource.prop("level"), UiSource.prop("levelCap"))`
  on `Character` (the package's `CharacterLevelInteractable` is the opposite: true at the cap).
- `AcquireCharacter` with the player's characters at `CharacterCollection`'s capacity gives nothing and still succeeds:
  GS2 drops the character it cannot store, and the rest of the transaction (such as a quest's other rewards) goes
  through. Compare `currentCapacityUsage` with `currentCapacity` in the game before an action that gives a character,
  or raise the capacity with `AddCharacterCapacity`.
- `VerifyCharacterLevelReached` passes while the character's level is at least `level`, for example as a condition of
  an exchange. `level` is the number `Character.level` shows, in the same numbers as `defaultLevelCap`, `maxLevelCap`
  and `IncreaseCharacterLevelCap`: all of them are GS2-Experience's rank and rank cap, unchanged. GS2 counts the rank
  from 1 (level 1 at 0 experience, as `threshold`'s description says), so `level` is not an index into `threshold`.
- `ConsumeCharacter` consumes one owned character, for example as the cost in an exchange that promotes another one.
  Fix `character` (the kind) in the master data, and pass `itemSetName` as a placeholder such as `#{itemSetName}`
  that the game sends in the action's `config`. The game gets the name with
  `Gs2.Gs2Inventory.Model.ItemSet.GetItemSetNameFromGrn(character.PropertyId)`. Nothing excludes the character being
  promoted: the game must not pass that character's own item set.
- A consumed character stays in the formations of `foundation-economy-character-formation`: consuming it does not
  touch them. Before the game saves such a formation again, it empties that place by passing it with
  `PropertyId = ""` (GS2 does not check the ownership of an empty place). See that package's usage notes.

## In the game

- Show the player's characters with a `CharacterListHandler` whose `_axis` is `InventoryCharacterUser`, and put the
  package's items in its item prefab, below the `CharacterListItemHandler`: `CharacterLevelLabel` shows
  `{level}/{levelCap}`, `CharacterExperienceGauge` the experience toward the next level, and
  `CharacterLevelActiveToggle` and `CharacterLevelInteractable` are true while the level is at its cap.
- A config entry is an `EzConfig` of the service that runs the action, such as
  `new Gs2.Unity.Gs2Exchange.Model.EzConfig { Key = "propertyId", Value = character.PropertyId }` for an exchange.
