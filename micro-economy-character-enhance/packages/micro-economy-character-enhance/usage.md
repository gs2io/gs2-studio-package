# micro-economy-character-enhance

Enhancing a character of `foundation-economy-character` by spending materials. A `CharacterEnhance` row is one
recipe (a GS2 enhance rate model); `CharacterEnhanceMaterial` rows are the materials, simple items of the inventory
`Material` in the namespace `CharacterEnhanceMaterial`.

## In the DSL

- The package ships no recipe and no material. Author at least one `CharacterEnhanceMaterial` row (the material
  inventory cannot be deployed without one) and a `CharacterEnhance` row for each recipe.
- Give materials to the player with the transform `AcquireCharacterEnhanceMaterial`, for example appended to a quest's
  rewards, and take them with `ConsumeCharacterEnhanceMaterial` (`material` the row id, `count` how many), for example
  as the cost of an exchange. GS2 refuses to take more than the player has, and the whole transaction fails.
  `foundation-economy-inventory`'s `ConsumeItem` cannot take them: it consumes from that package's own inventory, not
  from `CharacterEnhanceMaterial`.
- To enhance with fixed materials from a button, call the transform `EnhanceCharacter` from an action of your own,
  such as a GS2-Exchange rate model's `acquireActions`: `enhance` the recipe row id, `targetItemSetId` the placeholder
  `#{propertyId}` that the game sends in the action's `config`, `materialItemSetId`
  `grn:gs2:{region}:{ownerId}:inventory:CharacterEnhanceMaterial:user:{userId}:simple:inventory:Material:item:<material row id>`
  and `count`.

  A rate model mounted on `foundation-economy-character`'s `Character` (this package has no `Character`, so read that
  package's surface too), and an `EnhanceWithPotion` button action on the character that sends the character's
  `propertyId` as `config` (from the package's live demo, with the recipe row `Basic` and the material row `potion`):

  ```ts
  import {
    ActionProgram, Arg, Bind, defineMasterDataResource, definePackage, dependencyPackage, Source,
    transactionSettingV2,
  } from "gs2-studio-dsl";
  import { GS2 } from "gs2-studio-dsl/gs2";
  import characterSurface from "./surfaces/foundation-economy-character.json";
  import enhanceSurface from "./surfaces/micro-economy-character-enhance.json";

  const character = dependencyPackage(characterSurface);
  const enhance = dependencyPackage(enhanceSurface);
  const Character = character.type("Character");

  const EnhanceWithPotionRateModel = defineMasterDataResource({
    model: GS2.exchange.RateModel,
    mount: Character,
    bindings: { name: Bind.domainProperty(Source.direct(Character, "id")) },
    arrayChildren: {
      acquireActions: [
        defineMasterDataResource({
          model: GS2.transaction.AcquireAction,
          mount: Character,
          actionProgram: ActionProgram.transform(enhance.packageId, enhance.transformId("EnhanceCharacter"), [
            Arg.static("enhance", "Basic"),
            Arg.placeholder("targetItemSetId", "#{propertyId}"),
            Arg.static(
              "materialItemSetId",
              "grn:gs2:{region}:{ownerId}:inventory:CharacterEnhanceMaterial:user:{userId}:simple:inventory:Material:item:potion"
            ),
            Arg.static("count", 1),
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
            { name: "value", source: { kind: "domainProperty", propertyName: character.propertyId("Character", "propertyId") } },
          ],
        },
      ],
    },
  } as const;

  // In definePackage({ ... }), with foundation-economy-character and micro-economy-character-enhance among the
  // dependencies:
  delegatedActions: [
    { target: Character, methodName: "EnhanceWithPotion", action: {
      targetActionKey: "Gs2Exchange:RateModel.Exchange",
      targetResource: EnhanceWithPotionRateModel,
      parameterOverrides: [{ parameterName: "count", source: { kind: "static", value: 1 } }, PROPERTY_ID_CONFIG],
    } },
  ],
  masterDataResources: [
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static("CharacterEnhanceWithPotion"),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [EnhanceWithPotionRateModel],
    }),
  ],
  ```

  For details, see "Passing a row's values to a dependency's rate model" in the REFERENCE.md of `gs2-studio-dsl`.

## In the game

- To let the player choose the materials, call the generated method `Enhance` on the recipe's binder from your own
  code; the package has no button for it, as the target and the materials are not in any row.

  ```csharp
  await recipeHandler.Binder!.Enhance(
      targetItemSetId: character.PropertyId,
      materials: new[] { new Gs2.Unity.Gs2Enhance.Model.EzMaterial { MaterialItemSetId = material.ItemId, Count = 3 } });
  ```

  - `recipeHandler` is a `CharacterEnhanceHandler` whose `_id` is the recipe's row id; its `Binder` is null until
    the row has loaded.
  - `targetItemSetId` is the character's `propertyId` (its item set GRN).
  - Each material's `MaterialItemSetId` is the `ItemId` of the `CharacterEnhanceMaterial` binder of that material
    (`material` above), the GRN of the player's simple item of it; `Count` is how many to spend.
  - `ItemId` is read by the same load as `Count`: on the `Binder` of a `CharacterEnhanceMaterialHandler` whose `_id`
    is the material's row id, and on the binders of a `CharacterEnhanceMaterialListHandler` whose `_axis` is
    `InventoryCharacterEnhanceMaterialMaster` (every material; code generated by GS2 Studio 2026.12.26 or later) or
    `InventoryCharacterEnhanceMaterialUser` (the materials the player owns). GS2 answers a material the player never
    acquired with a count of 0 and its GRN, so `ItemId` has a value wherever the load ran. It is empty on a binder
    whose `LoadedUserdataInventoryCharacterEnhanceMaterialSimpleItemModel` is false, which did not read it, and on a
    list row that names a material GS2 has since removed.
- Show how many of a material the player owns with `CharacterEnhanceMaterialCountLabel` or
  `CharacterEnhanceMaterialCountValue`, below a `CharacterEnhanceMaterialHandler` whose `_id` is the material's row id.
- The gained experience goes to the character's `:level` key, the one whose level and experience
  `foundation-economy-character` shows.
