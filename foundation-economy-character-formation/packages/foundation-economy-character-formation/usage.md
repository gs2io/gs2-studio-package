# foundation-economy-character-formation

Formations of characters of `foundation-economy-character` a player saves. `CharacterFormation` sets how many
formations a player can save; each `CharacterFormationSlot` row is one place in a formation; a
`CharacterFormationForm` is one saved formation, identified by its save area index (`0` for the first).

## In the DSL

- The package ships no row. Author the `CharacterFormation` row (`initialSaveArea`, `maximumSaveArea`) and one
  `CharacterFormationSlot` row per place, with `propertyRegex` matching the characters that may be placed there.
- Give a player more save areas with the transform `IncreaseSaveArea`.

## In the game

- Save a formation with the generated method `Save` on the form's binder, from your own code, such as an edit screen:
  the new formation is not in any row, so the package has no button for it.

  ```csharp
  await formHandler.Binder!.Save(new[] {
      new Gs2.Unity.Gs2Formation.Model.EzSlot { Name = "<slot row id>", PropertyId = character.PropertyId },
      // ... one entry per place
  });
  ```

  - `formHandler` is a `CharacterFormationFormHandler` whose Inspector field `_index` is the save area index (an
    int, `0` for the first); `SetKeys(index)` changes it at run time. Its `Binder` is null until the form has loaded.
  - Pass every place of the formation, not only the ones that changed: the call saves the whole form.
  - `Name` is a `CharacterFormationSlot` row id; `PropertyId` is the character's `propertyId` (its item set GRN).
  - GS2 checks that the player owns every character placed and refuses the save when one is not owned; `Save` then
    throws.
