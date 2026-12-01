# micro-economy-character-grade

Grades that raise the level cap of a character of `foundation-economy-character`. Each `CharacterGradeStep` row is
one grade and the level cap it unlocks; the overlay of `Character` adds the character's current `grade`.

## In the DSL

- The package ships no grade. Author one `CharacterGradeStep` row per grade, with ids of the same number of digits
  (`grade01`, `grade02`, ...) when there are ten grades or more: `rankCapValue`'s description says why.
- Promote with the transform `PromoteCharacterGrade`, from an action of your own such as a GS2-Exchange rate model's
  `acquireActions`. Pass `propertyId` as `#{propertyId}:level`, the key whose level `foundation-economy-character`
  shows, and have the game send the character's `propertyId` in the action's `config` (key `propertyId`). Put the
  cost of a promotion, such as materials, in the same rate model's `consumeActions`.
- Do not use GS2-Enhance's limit break (unleash) with this package: it writes the grade under the character's
  `propertyId` without `:level`, so the level cap the package shows does not rise.
