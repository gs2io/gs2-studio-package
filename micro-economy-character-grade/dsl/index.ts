import {
  Bind,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  defineOverlayDomainType,
  definePackage,
  defineUserDataResource,
  dependencyPackage,
  OutputMap,
  PT,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { CHARACTER_LEVEL_KEY_SUFFIX } from "../../dsl/characterLevelKey";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import characterSurface from "../../foundation-economy-character/dsl/dependency-surface.json";

import usageNotes from "./USAGE.md?raw";

const character = dependencyPackage(characterSurface);

const CHARACTER_PROPERTY_ID = character.propertyId("Character", "propertyId");

const CHARACTER_EXPERIENCE_MODEL_RESOURCE_ID = character.resourceId("experience.ExperienceModel");

const CharacterGradeStep = defineDomainType("CharacterGradeStep", {
  properties: {
    rankCapValue: PT.int64().masterData().required(),
    propertyIdRegex: PT.string().masterData().required(),
    gradeUpPropertyIdRegex: PT.string().masterData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "グレード段階",
      description: "対象キャラクターの条件、グレードアップ先、ランク上限を設定します。",
    },
    en: {
      label: "Grade step",
      description:
        "Defines eligible characters, the grade-up target, and rank cap for a grade step.",
    },
  },
  localizedProperties: {
      id: jaEnId("グレード段階", "grade step"),
      rankCapValue: jaEnField(
        "レベル上限",
        "Level cap",
        "このグレードのレベル上限です。キャラクターは入手直後にグレード 1 なので、1 行目がグレード 1（入手直後）、N 行目がグレード N の上限で、最後の行より上のグレードは最後の行の値を使います。最初に行が適用されるまでは、キャラクターの経験値の初期レベル上限（defaultLevelCap）が使われるので、1 行目はその値とそろえます。行は ID の昇順（文字ごとの比較）に並ぶので、grade10 は grade2 より前に来ます。grade01、grade02 のように ID の桁をそろえます。",
        "Level cap at this grade. A character is at grade 1 when obtained, so the first row is the cap of grade 1 (a character just obtained), the N-th row that of grade N, and grades above the last row use the last row's. Until a row is first applied, a character has its experience's initial level cap (defaultLevelCap): give the first row that value. Rows are ordered by ID, compared character by character, so grade10 comes before grade2: give the IDs the same number of digits, such as grade01, grade02.",
        { ja: "レベル", en: "levels" }
      ),
      propertyIdRegex: jaEnField(
        "対象キャラクター条件",
        "Target character pattern",
        "このグレード段階を適用できるキャラクターの正規表現です。照合対象はキャラクター個体ID（アイテムセットの GRN）です。",
        "Regular expression matching characters eligible for this grade. It is matched against the character instance ID (its item set GRN)."
      ),
      gradeUpPropertyIdRegex: jaEnField(
        "素材キャラクター条件",
        "Material character pattern",
        "グレードアップ素材として消費できるキャラクターの正規表現です。照合対象はキャラクター個体ID（アイテムセットの GRN）です。",
        "Regular expression matching characters that may be consumed for grade-up. It is matched against the character instance ID (its item set GRN)."
      ),
    },
});

const Character = defineOverlayDomainType("Character", character.overlay("Character"), {
  properties: {
    grade: PT.int64().userData().required(),
  },
  localizedDisplay: {
    ja: {
      label: "キャラクター",
      description: "プレイヤーが所持するキャラクターごとの現在グレードを管理します。",
    },
    en: {
      label: "Character",
      description: "Tracks the current grade of each character owned by a player.",
    },
  },
  localizedProperties: {
    grade: jaEnField(
      "現在グレード",
      "Current grade",
      "キャラクターが現在到達しているグレードです。",
      "Current grade reached by the character.",
      { ja: "段階", en: "grades" }
    ),
  },
});

const GradeModel = defineMasterDataResource({
  model: GS2.grade.GradeModel,
  bindings: {
      name: Bind.static("CharacterGrade"),
      metadata: Bind.static(""),
      // The rank cap goes to the level key that enhancement and foundation-economy-character use.
      acquireExperienceSuffix: Bind.static(CHARACTER_LEVEL_KEY_SUFFIX),
    },
  grnFieldMounts: [
    { parameterName: "experienceModelId", mountedResource: CHARACTER_EXPERIENCE_MODEL_RESOURCE_ID, keyMappings: [
      { grnKeyName: "namespaceName", sourceKeyName: "namespaceName" },
      { grnKeyName: "experienceName", sourceKeyName: "experienceName" },
    ] },
  ],
  arrayChildren: {
    gradeEntries: [
      defineMasterDataResource({
  model: GS2.grade.GradeEntryModel,
  mount: CharacterGradeStep,
  bindings: {
          metadata: Bind.static(""),
          rankCapValue: Bind.domainProperty(Source.direct(CharacterGradeStep, "rankCapValue")),
          propertyIdRegex: Bind.domainProperty(
            Source.direct(CharacterGradeStep, "propertyIdRegex")
          ),
          gradeUpPropertyIdRegex: Bind.domainProperty(
            Source.direct(CharacterGradeStep, "gradeUpPropertyIdRegex")
          ),
        },
}),
    ],
  },
});

const PromoteCharacterGradeTransform = defineActionTransform("PromoteCharacterGrade", {
  category: "acquire",
  parameters: {
    propertyId: { type: PT.string() },
    gradeValue: { type: PT.int64() },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Grade:AddGradeByUserId",
    resource: () => GradeModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      gradeName: OutputMap.resourceKey(),
      propertyId: OutputMap.parameter("propertyId"),
      gradeValue: OutputMap.parameter("gradeValue"),
    },
  },
  ],
});

const ApplyCharacterGradeRankCapTransform = defineActionTransform("ApplyCharacterGradeRankCap", {
  category: "acquire",
  parameters: {
    propertyId: { type: PT.string() },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Grade:ApplyRankCapByUserId",
    resource: () => GradeModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      gradeName: OutputMap.resourceKey(),
      propertyId: OutputMap.parameter("propertyId"),
    },
  },
  ],
});

const VerifyCharacterGradeReachedTransform = defineActionTransform("VerifyCharacterGradeReached", {
  category: "verify",
  parameters: {
    propertyId: { type: PT.string() },
    gradeValue: { type: PT.int64() },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Grade:VerifyGradeByUserId",
    resource: () => GradeModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      gradeName: OutputMap.resourceKey(),
      verifyType: OutputMap.static("greaterEqual"),
      propertyId: OutputMap.parameter("propertyId"),
      gradeValue: OutputMap.parameter("gradeValue"),
      multiplyValueSpecifyingQuantity: OutputMap.static(false),
    },
  },
  ],
});

// GS2 adds a grade without stopping at the last grade step, so a promotion's exchange verifies the grade is below the last one.
const VerifyCharacterGradeBelowTransform = defineActionTransform("VerifyCharacterGradeBelow", {
  category: "verify",
  parameters: {
    propertyId: { type: PT.string() },
    gradeValue: {
      type: PT.int64(),
      description:
        "Passes while the character's grade is less than this value. Give the highest grade, the number of CharacterGradeStep rows, to refuse a promotion past it.",
    },
  },
  outputs: [
    {
    kind: "direct",
    actionName: "Gs2Grade:VerifyGradeByUserId",
    resource: () => GradeModel,
    parameterMappings: {
      namespaceName: OutputMap.resourceKey(),
      userId: OutputMap.placeholder("#{userId}"),
      gradeName: OutputMap.resourceKey(),
      verifyType: OutputMap.static("less"),
      propertyId: OutputMap.parameter("propertyId"),
      gradeValue: OutputMap.parameter("gradeValue"),
      multiplyValueSpecifyingQuantity: OutputMap.static(false),
    },
  },
  ],
});

export const microEconomyCharacterGrade = definePackage({
  id: "micro-economy-character-grade",
  version: "0.0.6",
  usageNotes,
  display: {
    ja: {
      label: "キャラクター限界突破",
      description:
        "キャラクターのグレードを上げてレベル上限を引き上げます。段階ごとに上限値と対象キャラクターを設定できます。",
    },
    en: {
      label: "Character Grades",
      description:
        "Promotes a character through grades, each raising its level cap, with per-step caps and eligibility.",
    },
  },
  dependencies: {
    "foundation-economy-character": "github:gs2io/gs2-studio-package",
  },
  domainTypes: [CharacterGradeStep, Character],
  masterDataResources: [
    defineMasterDataResource({
  model: GS2.grade.Namespace,
  bindings: {
        name: Bind.static("CharacterGrade"),
        ...Bind.nulls("changeGradeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
  children: [
    GradeModel,
  ],
}),
  ],
  userDataResources: [
    defineUserDataResource({
  model: GS2.grade.Status,
  mount: Character,
  linkedMaster: GradeModel,
  bindings: {
        gradeValue: Bind.domainProperties([Source.direct(Character, "grade")]),
        // Use the dependency's PropertyId to preserve inherited identity in this overlay. GS2-Enhance's limit break keys the
        // grade the same way, and the grade model's acquireExperienceSuffix carries the rank cap to the level key.
        propertyId: Bind.domainProperty(Source.direct(Character, CHARACTER_PROPERTY_ID)),
        statusId: Bind.skip(),
        gradeName: Bind.skip(),
        userId: Bind.skip(),
      },
}),
  ],
  actionTransforms: [
    PromoteCharacterGradeTransform,
    ApplyCharacterGradeRankCapTransform,
    VerifyCharacterGradeReachedTransform,
    VerifyCharacterGradeBelowTransform,
  ],
});
