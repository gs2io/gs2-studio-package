# micro-economy-character-grade

Grades that raise the level cap of a character of `foundation-economy-character`. Each `CharacterGradeStep` row is
one grade and the level cap it unlocks; each `CharacterGradePromotion` row is the promotion from one grade to the next,
with its cost; the overlay of `Character` adds the character's current `grade`.

## Promoting a character

- Author one `CharacterGradePromotion` row per grade a character can be promoted from, such as
  `instance(grade.type("CharacterGradePromotion"), "grade1", { [grade.propertyId("CharacterGradePromotion",
  "fromGrade")]: 1 })`. `fromGrade` is the grade before the promotion, and the promotion raises it by one. A character
  is at grade 1 when obtained, so `fromGrade` is 1 or more. Write no row for the highest grade: a grade without a row
  cannot be promoted from, which is what stops a character at the highest grade.
- The package makes one GS2-Exchange rate per row, in its namespace `CharacterGradePromotion`: give no namespace of
  your own that name. Before anything is spent, the rate checks that the character's grade equals `fromGrade` and that
  the exchange's count is 1, so a promotion never skips a grade and, as long as no row's `fromGrade` is the highest
  grade, never goes past the highest grade. You add no grade check of your own.
- The cost is the row's `consumeActions`, an action list: append it in an overlay of `CharacterGradePromotion` with
  `actionPropertyTransforms`, such as `foundation-economy-inventory`'s `ConsumeItem`. GS2 refuses a promotion whose
  cost the player cannot pay, and the whole transaction fails.
- Conditions of your own go in the row's `verifyActions` the same way, with a verify transform. GS2 runs every check
  before anything is spent, in no guaranteed order: when several fail, the error the game gets may be any of them.

In the game:

- A player promotes with the package's `CharacterGradePromotionPromoteButton` (surface key `PromoteButton` on
  `CharacterGradePromotion`), which calls the generated method `Promote` on the row. It takes no argument from the
  button: it sends count 1 and the row's `owner` as the character to promote.
- Put the button below a `CharacterGradePromotionHandler` whose Inspector fields are `_id`, the row id, and `_owner`,
  the character's `propertyId`, or below a `CharacterGradePromotionListItemHandler` in the item prefab of a
  `CharacterGradePromotionListHandler` whose `_owner` is set.
- The row's `currentGrade` is that character's grade. Let the button be pressed only while `currentGrade` equals
  `fromGrade`, with an `interactable` or `activeToggle` of your own on the two. GS2 refuses the other rows anyway, and
  the refusal reaches the button's `OnFailed`.

## Grade steps

- The package ships no grade. Author one `CharacterGradeStep` row per grade, with ids of the same number of digits
  (`grade01`, `grade02`, ...) when there are ten grades or more: `rankCapValue`'s description says why.
- A character is at grade 1 when obtained (the package sets no GS2 `defaultGrades`), so the first row is the level cap
  of grade 1, a character just obtained, and the second row the cap after one promotion by `gradeValue` 1. Grade N
  uses the N-th row, and grades above the last row use the last row.
- GS2 writes a row's cap to the character only when the grade changes or `ApplyCharacterGradeRankCap` runs. Until
  then a character just obtained has the initial level cap of `foundation-economy-character` (`defaultLevelCap` of
  its `CharacterExperience` row). Give the first row the same value as `defaultLevelCap`, or the cap of a grade 1
  character changes when `ApplyCharacterGradeRankCap` runs.
- Promoting through a rate of your own, as up to 0.0.6, still works: put the transform `PromoteCharacterGrade` in a
  GS2-Exchange rate model's `acquireActions`, with `propertyId` `#{propertyId}` (the character's `propertyId`, which
  the game sends in the action's `config` under the key `propertyId`) and `gradeValue` 1. GS2 adds a grade without
  stopping at the last row, so such a rate must also put the transform `VerifyCharacterGradeBelow` in its
  `verifyActions`, with `propertyId` `#{propertyId}` and `gradeValue` the highest grade, and the game must keep the
  exchange's `count` at 1. Without it, a character at the highest grade can still be promoted: the promotion spends
  its cost and raises nothing the player can see. `CharacterGradePromotion` rows do both for you.
- GS2-Enhance's limit break (unleash) can raise these grades: it keys a grade by the character's `propertyId`, as this
  package does, and the grade model sends the level cap to the `:level` key.
- Up to 0.0.3 the package kept a grade under the character's `propertyId` with `:level` appended. From 0.0.4,
  `PromoteCharacterGrade`, `ApplyCharacterGradeRankCap` and `VerifyCharacterGradeReached` all take the character's
  `propertyId` as it is: drop `:level` from what you pass them, or the grade goes under the `:level` key and the level
  cap under `:level:level`. A grade raised before 0.0.4 stays under the old key, so the character's grade starts again
  at 1; the level cap it raised stays until the grade changes or `ApplyCharacterGradeRankCap` runs.
- From 0.0.6 to 0.0.7: replace a promotion rate of your own with `CharacterGradePromotion` rows, one per grade below
  the highest, each with the rate's cost, and replace its button with `CharacterGradePromotionPromoteButton`. The
  grades already raised stay: both promote the same grade of the same character. A rate of your own keeps working
  if you leave it.
