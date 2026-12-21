import {
  Bind,
  defineDomainType,
  defineMasterDataResource,
  definePackage,
  defineUserDataResource,
  PT,
  Source,
  transactionSettingV2,
} from "gs2-studio-dsl";

import { GS2 } from "gs2-studio-dsl/gs2";

import { jaEnField, jaEnId } from "../../dsl/jaEnField";

import usageNotes from "./USAGE.md?raw";

const CloudSaveData = defineDomainType("CloudSaveData", {
  properties: {
    status: PT.string().userData(),
    generation: PT.string().userData(),
    updatedAt: PT.timestamp().userData(),
  },
  localizedDisplay: {
    ja: {
      label: "クラウドセーブのデータ",
      description:
        "プレイヤーが GS2-Datastore に置いたデータの控えです。1 行が 1 つのデータで、行の ID がデータの名前です。",
    },
    en: {
      label: "Cloud save data",
      description:
        "A copy of the player's data kept in GS2-Datastore. Each row is one piece of data, and the row's ID is its name.",
    },
  },
  localizedProperties: {
    id: jaEnId("クラウドセーブのデータ", "cloud save data"),
    status: jaEnField(
      "状態",
      "Status",
      "データの状態です。ACTIVE は保存済み、UPLOADING は保存を始めて終わっていない（前に保存した内容は読める）、DELETED は削除済みです。このセッションでまだ保存・読み込み・一覧の取得をしていなければ空です。",
      "State of the data: ACTIVE is saved, UPLOADING is a save started and not finished (what was saved before can still be read), and DELETED is deleted. Empty until the session saves, loads or lists the data."
    ),
    generation: jaEnField(
      "世代",
      "Generation",
      "保存のたびに変わる、データの版の識別子です。保存が終わっていない間と、このセッションでまだ保存・読み込み・一覧の取得をしていない間は空です。",
      "Identifier of the data's version, changed by each save. Empty while a save has not finished, and until the session saves, loads or lists the data."
    ),
    updatedAt: jaEnField(
      "更新日時",
      "Updated at",
      "データを最後に更新した日時です。このセッションでまだ保存・読み込み・一覧の取得をしていなければ空です。",
      "When the data was last updated. Empty until the session saves, loads or lists the data."
    ),
  },
});

export const foundationCoreCloudSave = definePackage({
  id: "foundation-core-cloud-save",
  version: "0.0.2",
  usageNotes,
  display: {
    ja: {
      label: "クラウドセーブ",
      description:
        "プレイヤーのデータの控え（設定や端末にしかないデータ）を GS2-Datastore に置き、別の端末でも読み込めるようにします。",
    },
    en: {
      label: "Cloud Save",
      description:
        "Keeps a copy of a player's data, such as settings and data that only the device holds, in GS2-Datastore, to load it again on another device.",
    },
  },
  domainTypes: [CloudSaveData],
  masterDataResources: [
    defineMasterDataResource({
      model: GS2.datastore.Namespace,
      bindings: {
        name: Bind.static("CloudSave"),
        ...Bind.nulls("doneUploadScript", "logSetting"),
        transactionSettingV2: transactionSettingV2(),
      },
    }),
  ],
  userDataResources: [
    defineUserDataResource({
      model: GS2.datastore.DataObject,
      mount: CloudSaveData,
      bindings: {
        name: Bind.domainProperty(Source.direct(CloudSaveData, "id")),
        status: Bind.domainProperties([Source.direct(CloudSaveData, "status")]),
        generation: Bind.domainProperties([Source.direct(CloudSaveData, "generation")]),
        updatedAt: Bind.domainProperties([Source.direct(CloudSaveData, "updatedAt")]),
        userId: Bind.skip(),
      },
    }),
  ],
});
