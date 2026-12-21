# foundation-economy-character-formation

Formations of characters of `foundation-economy-character` a player saves. `CharacterFormation` sets how many
formations a player can save; each `CharacterFormationSlot` row is one place in a formation; a
`CharacterFormationForm` is one saved formation, identified by its save area index (`0` for the first).

## In the DSL

- The package ships no row. Author the `CharacterFormation` row (`initialSaveArea`, `maximumSaveArea`) and one
  `CharacterFormationSlot` row per place, with `propertyRegex` matching the characters that may be placed there.
- `propertyRegex` is matched against the character's `propertyId`, its item set GRN. Leave it empty to accept every
  character: GS2 reads an empty pattern as `.*`. GS2 accepts a match anywhere in the GRN, so `item:knight` also
  accepts `item:knight_2`: to narrow a place, wrap the whole pattern in `^` and `$`, such as
  `^grn:gs2:{region}:{ownerId}:inventory:Character:user:{userId}:inventory:Character:item:knight:itemSet:.*$`. GS2 replaces
  `{region}`, `{ownerId}` and `{userId}` with the player's values before matching. A refused character makes `Save`
  throw (`formation.slot.propertyId.error.notMatchRegex`).
- A place accepts any item set the player owns, not only characters, as long as `propertyRegex` matches its GRN. For
  the cards of `foundation-economy-collection`, write
  `^grn:gs2:{region}:{ownerId}:inventory:Collection:user:{userId}:inventory:Collection:item:[^:]*:itemSet:.*$` (or the
  kind's id in place of `[^:]*`), and save the `propertyId` of the kind's `CollectionItem` row. GS2 checks the
  ownership the same way. The package still installs `foundation-economy-character`, its dependency, when no character
  is placed.
- Give a player more save areas with the transform `IncreaseSaveArea`.
- GS2 refuses a save that would place one character in two places of a formation (the form model's
  `enableUniquePropertyId` is on, and a character is the same when its `propertyId` is). The check covers the
  formation after the save, so it also refuses placing a character that a place you left out already holds. Two
  characters of the same kind are different characters and pass. A refused save makes `Save` throw
  (`formation.slot.propertyId.error.duplicated`) and changes nothing.

## In the game

- Save a formation with the generated method `Save` on the form's binder, from your own code, such as an edit screen:
  the new formation is not in any row, so the package has no button for it.

  ```csharp
  await formHandler.Binder!.Save(new[] {
      new Gs2.Unity.Gs2Formation.Model.EzSlot { Name = "<slot row id>", PropertyId = character.PropertyId },
      // ... one entry per place to change
  });
  ```

  - `formHandler` is a `CharacterFormationFormHandler` whose Inspector field `_index` is the save area index (an
    int, `0` for the first); `SetKeys(index)` changes it at run time. Its `Binder` is null until the form has loaded.
    A player who has never saved loads too, as an empty formation; an `_index` at or past the player's save areas fails
    to load (GS2's `formation.form.index.error.outOfRange`).
  - Only the places you pass change: a place you leave out keeps the character it has. To empty a place, pass it
    with an empty `PropertyId` (`PropertyId = ""`); GS2 then removes the place without checking ownership.
  - `Name` is a `CharacterFormationSlot` row id; `PropertyId` is the character's `propertyId` (its item set GRN).
  - GS2 checks that the player owns every character placed and refuses the save when one is not owned; `Save` then
    throws.
  - GS2 also refuses a character placed twice (see "In the DSL"). Showing that a character is already in another
    place, or not offering it there, still spares the player a refused save.
  - A character consumed with `foundation-economy-character`'s `ConsumeCharacter` (for example as the cost of a
    promotion) stays in every formation it was placed in. Before saving such a formation again, pass its place with
    `PropertyId = ""` to empty it.
