# micro-economy-character-grade

Grades that raise the level cap of a character of `foundation-economy-character`. Each `CharacterGradeStep` row is
one grade and the level cap it unlocks; the overlay of `Character` adds the character's current `grade`.

## In the DSL

- The package ships no grade. Author one `CharacterGradeStep` row per grade, with ids of the same number of digits
  (`grade01`, `grade02`, ...) when there are ten grades or more: `rankCapValue`'s description says why.
- A character is at grade 1 when obtained (the package sets no GS2 `defaultGrades`), so the first row is the level cap
  of grade 1, a character just obtained, and the second row the cap after one promotion by `gradeValue` 1. Grade N
  uses the N-th row, and grades above the last row use the last row.
- GS2 writes a row's cap to the character only when the grade changes or `ApplyCharacterGradeRankCap` runs. Until
  then a character just obtained has the initial level cap of `foundation-economy-character` (`defaultLevelCap` of
  its `CharacterExperience` row). Give the first row the same value as `defaultLevelCap`, or the cap of a grade 1
  character changes when `ApplyCharacterGradeRankCap` runs.
- Promote with the transform `PromoteCharacterGrade`, from an action of your own such as a GS2-Exchange rate model's
  `acquireActions`. Pass `propertyId` as `#{propertyId}:level`, the key whose level `foundation-economy-character`
  shows, and have the game send the character's `propertyId` in the action's `config` (key `propertyId`). Put the
  cost of a promotion, such as materials, in the same rate model's `consumeActions`.

  A rate model mounted on this package's `Character`, and a `LimitBreak` button action on the character that sends
  the character's `propertyId` as `config` (from the package's live demo):

  ```ts
  import {
    ActionProgram, Arg, Bind, defineMasterDataResource, definePackage, dependencyPackage, Source,
    transactionSettingV2,
  } from "gs2-studio-dsl";
  import { GS2 } from "gs2-studio-dsl/gs2";
  import gradeSurface from "./surfaces/micro-economy-character-grade.json";

  const grade = dependencyPackage(gradeSurface);
  const Character = grade.type("Character");

  const LimitBreakRateModel = defineMasterDataResource({
    model: GS2.exchange.RateModel,
    mount: Character,
    bindings: { name: Bind.domainProperty(Source.direct(Character, "id")) },
    arrayChildren: {
      acquireActions: [
        defineMasterDataResource({
          model: GS2.transaction.AcquireAction,
          mount: Character,
          actionProgram: ActionProgram.transform(grade.packageId, grade.transformId("PromoteCharacterGrade"), [
            Arg.placeholder("propertyId", "#{propertyId}:level"),
            Arg.static("gradeValue", 1),
          ]),
        }),
      ],
    },
  });

  const PROPERTY_ID_CONFIG = {
    parameterName: "config",
    source: {
      kind: "listEntries",
      entries: [
        {
          kind: "fields",
          fields: [
            { name: "key", source: { kind: "static", value: "propertyId" } },
            { name: "value", source: { kind: "domainProperty", propertyName: grade.propertyId("Character", "propertyId") } },
          ],
        },
      ],
    },
  } as const;

  // In definePackage({ ... }), with micro-economy-character-grade among the dependencies:
  delegatedActions: [
    { target: Character, methodName: "LimitBreak", action: {
      targetActionKey: "Gs2Exchange:RateModel.Exchange",
      targetResource: LimitBreakRateModel,
      parameterOverrides: [{ parameterName: "count", source: { kind: "static", value: 1 } }, PROPERTY_ID_CONFIG],
    } },
  ],
  masterDataResources: [
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static("CharacterLimitBreak"),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [LimitBreakRateModel],
    }),
  ],
  ```

  For details, see "Passing a row's values to a dependency's rate model" in the REFERENCE.md of `gs2-studio-dsl`.
- Do not use GS2-Enhance's limit break (unleash) with this package: it writes the grade under the character's
  `propertyId` without `:level`, so the level cap the package shows does not rise.
