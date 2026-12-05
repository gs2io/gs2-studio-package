import {
  ActionProgram,
  Arg,
  Bind,
  defineActionTransform,
  defineDomainType,
  defineMasterDataResource,
  defineOverlayDomainType,
  definePackage,
  defineUiComponent,
  defineUserDataResource,
  dependencyPackage,
  OutputMap,
  PT,
  Source,
  transactionSettingV2,
  UiItem,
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
    rankCapValue: PT.int64().assetDelivery().required(),
    propertyIdRegex: PT.string().assetDelivery().required(),
    gradeUpPropertyIdRegex: PT.string().assetDelivery().required(),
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

const CharacterGradePromotion = defineDomainType("CharacterGradePromotion", {
  properties: {
    fromGrade: PT.int64().assetDelivery().required(),
    consumeActions: PT.listOf(PT.consumeAction()).masterData().required(),
    verifyActions: PT.listOf(PT.verifyAction()).masterData(),
    currentGrade: PT.int64().userData(),
    owner: PT.string(),
  },
  localizedDisplay: {
    ja: {
      label: "グレード昇格",
      description: "あるグレードから次のグレードへ上げるときの代価と追加の条件を設定します。",
    },
    en: {
      label: "Grade promotion",
      description:
        "Defines the cost and extra conditions of promoting a character from one grade to the next.",
    },
  },
  localizedProperties: {
    id: jaEnId("グレード昇格", "grade promotion"),
    fromGrade: jaEnField(
      "昇格元グレード",
      "From grade",
      "この行で上げられる、昇格前のグレードです。キャラクターのグレードがこの値のときだけ、1 つ上のグレードへ上げられます。キャラクターは入手直後にグレード 1 なので 1 以上を書き、最高グレードの行は書きません。",
      "The grade this row promotes from. Only a character at exactly this grade can be promoted, by one grade. A character is at grade 1 when obtained, so give 1 or more, and write no row for the highest grade.",
      { ja: "段階", en: "grades" }
    ),
    consumeActions: jaEnField(
      "昇格コスト",
      "Promotion costs",
      "この段階の昇格で実行する消費アクションです。",
      "Consume actions executed to promote a character from this grade."
    ),
    verifyActions: jaEnField(
      "追加の昇格条件",
      "Extra promotion conditions",
      "昇格の前に確かめる検証アクションです。グレードが昇格元と一致することはパッケージが確かめるので、それ以外の条件を書きます。",
      "Verify actions checked before the promotion. The package already checks that the grade is the row's from grade: add only conditions of your own."
    ),
    currentGrade: jaEnField(
      "現在グレード",
      "Current grade",
      "対象キャラクターの現在のグレードです。昇格元グレードと等しい行だけが昇格できます。",
      "Current grade of the promoted character. Only the row whose from grade equals it can promote.",
      { ja: "段階", en: "grades" }
    ),
    owner: jaEnField(
      "対象キャラクター",
      "Promoted character",
      "昇格するキャラクターを指す識別子（キャラクターの propertyId）です。",
      "Identifier of the character to promote (the character's propertyId)."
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

// GS2-Exchange multiplies every verify action by the exchange's count, but GS2-Grade multiplies the grade only when
// multiplyValueSpecifyingQuantity is true. Requiring both the grade and the grade times count to equal fromGrade refuses a
// promotion from any other grade, and an exchange whose count is not 1 whenever fromGrade is 1 or more. Each check is its own
// element: a transform with two outputs cannot fill one element of an action list.
function gradeEqualsFromGrade(multiplyValueSpecifyingQuantity: boolean) {
  return defineMasterDataResource({
    model: GS2.transaction.VerifyAction,
    mount: CharacterGradePromotion,
    resourceLink: () => GradeModel,
    actionProgram: ActionProgram.concrete("Gs2Grade:VerifyGradeByUserId", {
      namespaceName: Bind.resourceKey(),
      userId: Bind.placeholder("#{userId}"),
      gradeName: Bind.resourceKey(),
      verifyType: Bind.static("equal"),
      propertyId: Bind.placeholder("#{propertyId}"),
      gradeValue: Bind.domainProperty(
        Source.parent(Source.direct(CharacterGradePromotion, "fromGrade"))
      ),
      multiplyValueSpecifyingQuantity: Bind.static(multiplyValueSpecifyingQuantity),
    }),
  });
}

// One rate per promotion row: the package's grade check comes first, then the author's verify actions.
const PromotionRateModel = defineMasterDataResource({
  model: GS2.exchange.RateModel,
  mount: CharacterGradePromotion,
  bindings: {
    name: Bind.domainProperty(Source.direct(CharacterGradePromotion, "id")),
  },
  arrayChildren: {
    verifyActions: [
      gradeEqualsFromGrade(false),
      gradeEqualsFromGrade(true),
      defineMasterDataResource({
        model: GS2.transaction.VerifyAction,
        mount: CharacterGradePromotion,
        actionProgram: ActionProgram.domainProperty(
          Source.parent(Source.direct(CharacterGradePromotion, "verifyActions"))
        ),
      }),
    ],
    consumeActions: [
      defineMasterDataResource({
        model: GS2.transaction.ConsumeAction,
        mount: CharacterGradePromotion,
        actionProgram: ActionProgram.domainProperty(
          Source.parent(Source.direct(CharacterGradePromotion, "consumeActions"))
        ),
      }),
    ],
    acquireActions: [
      defineMasterDataResource({
        model: GS2.transaction.AcquireAction,
        mount: CharacterGradePromotion,
        actionProgram: ActionProgram.transform(PromoteCharacterGradeTransform, [
          Arg.placeholder("propertyId", "#{propertyId}"),
          Arg.static("gradeValue", 1),
        ]),
      }),
    ],
  },
});

export const microEconomyCharacterGrade = definePackage({
  id: "micro-economy-character-grade",
  version: "0.0.8",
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
  domainTypes: [CharacterGradeStep, CharacterGradePromotion, Character],
  // Promote runs the row's rate with count 1, sending the row's owner as the propertyId the rate's actions read.
  delegatedActions: [
    { target: CharacterGradePromotion, methodName: "Promote", action: {
      targetActionKey: "Gs2Exchange:RateModel.Exchange",
      targetResource: PromotionRateModel,
      parameterOverrides: [
        { parameterName: "count", source: { kind: "static", value: 1 } },
        { parameterName: "config", source: { kind: "listEntries", entries: [
          { kind: "fields", fields: [
            { name: "key", source: { kind: "static", value: "propertyId" } },
            { name: "value", source: { kind: "domainProperty", propertyName: "owner" } },
          ] },
        ] } },
      ],
    } },
  ],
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
    defineMasterDataResource({
      model: GS2.exchange.Namespace,
      bindings: {
        name: Bind.static("CharacterGradePromotion"),
        ...Bind.nulls("acquireAwaitScript", "exchangeScript", "incrementalExchangeScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
      children: [PromotionRateModel],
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
    defineUserDataResource({
      model: GS2.grade.Status,
      mount: CharacterGradePromotion,
      linkedMaster: GradeModel,
      bindings: {
        gradeValue: Bind.domainProperties([Source.direct(CharacterGradePromotion, "currentGrade")]),
        propertyId: Bind.domainProperty(Source.direct(CharacterGradePromotion, "owner")),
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
  uiComponents: [
    defineUiComponent(CharacterGradePromotion, {
      items: [
        UiItem.buttonAction("PromoteButton", "Promote", undefined, { name: "CharacterGradePromotion" }),
      ],
    }),
  ],
});
