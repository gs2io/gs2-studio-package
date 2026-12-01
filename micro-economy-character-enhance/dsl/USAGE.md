# micro-economy-character-enhance

Enhancing a character of `foundation-economy-character` by spending materials. A `CharacterEnhance` row is one
recipe (a GS2 enhance rate model); `CharacterEnhanceMaterial` rows are the materials, simple items of the inventory
`Material` in the namespace `CharacterEnhanceMaterial`.

## In the DSL

- The package ships no recipe and no material. Author at least one `CharacterEnhanceMaterial` row (the material
  inventory cannot be deployed without one) and a `CharacterEnhance` row for each recipe.
- Give materials to the player with the transform `AcquireCharacterEnhanceMaterial`, for example appended to a quest's
  rewards.
- To enhance with fixed materials from a button, call the transform `EnhanceCharacter` from an action of your own,
  such as a GS2-Exchange rate model's `acquireActions`: `enhance` the recipe row id, `targetItemSetId` the placeholder
  `#{propertyId}` that the game sends in the action's `config`, `materialItemSetId`
  `grn:gs2:{region}:{ownerId}:inventory:CharacterEnhanceMaterial:user:{userId}:simple:inventory:Material:item:<material row id>`
  and `count`.

## In the game

- To let the player choose the materials, call the generated method `Enhance` on the recipe's binder from your own
  code; the package has no button for it, as the target and the materials are not in any row.

  ```csharp
  await recipeHandler.Binder!.Enhance(
      targetItemSetId: character.PropertyId,
      materials: new[] { new Gs2.Unity.Gs2Enhance.Model.EzMaterial { MaterialItemSetId = materialItemId, Count = 3 } });
  ```

  - `recipeHandler` is a `CharacterEnhanceHandler` whose `_id` is the recipe's row id; its `Binder` is null until
    the row has loaded.
  - `targetItemSetId` is the character's `propertyId` (its item set GRN).
  - Each material's `MaterialItemSetId` is the GRN of the player's simple item of that material (the SDK's
    `EzSimpleItem.ItemId`), and `Count` how many to spend.
- Show how many of a material the player owns with `CharacterEnhanceMaterialCountLabel` or
  `CharacterEnhanceMaterialCountValue`, below a `CharacterEnhanceMaterialHandler` whose `_id` is the material's row id.
- The gained experience goes to the character's `:level` key, the one whose level and experience
  `foundation-economy-character` shows.
