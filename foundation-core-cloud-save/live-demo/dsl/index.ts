import {
  definePackage,
  defineUiComponent,
  dependencyPackage,
  instance,
  UiItem,
  UiSource,
} from "gs2-studio-dsl";

import { liveDemoDependencies } from "../../../dsl/liveDemoDependencies";

import cloudSaveSurface from "../../dsl/dependency-surface.json";

const cloudSave = dependencyPackage(cloudSaveSurface);

const CloudSaveData = cloudSave.type("CloudSaveData");

// The page's settings panel saves under this name, and its handwritten code names the same data.
const SETTINGS = "settings";

export const foundationCoreCloudSaveDemo = definePackage({
  id: "foundation-core-cloud-save-demo",
  version: "0.0.1",
  display: {
    ja: {
      label: "クラウドセーブ（デモデータ）",
      description:
        "ライブデモ用に、設定を保存するデータ settings と、その状態の表示項目を提供します。保存と読み込みはデモの手書きのコードが SDK を呼びます。",
    },
    en: {
      label: "Cloud Save (demo data)",
      description:
        "Supplies the live demo's data settings, which keeps the visitor's settings, and what the page shows of its state. The demo's handwritten code calls the SDK to save and load it.",
    },
  },
  dependencies: liveDemoDependencies(cloudSave.packageId),
  instances: [instance(CloudSaveData, SETTINGS, {})],
  uiComponents: [
    defineUiComponent(CloudSaveData, {
      items: [
        UiItem.templateLabel("NameLabel", "{id}", { id: UiSource.prop("id") }, { name: "CloudSaveData" }),
        UiItem.templateLabel(
          "StatusLabel",
          "{status}",
          { status: UiSource.inheritedProp(cloudSave.propertyId("CloudSaveData", "status")) },
          { name: "CloudSaveData" }
        ),
        UiItem.templateLabel(
          "GenerationLabel",
          "{generation}",
          { generation: UiSource.inheritedProp(cloudSave.propertyId("CloudSaveData", "generation")) },
          { name: "CloudSaveData" }
        ),
        UiItem.templateLabel(
          "UpdatedAtLabel",
          "{updatedAt}",
          { updatedAt: UiSource.inheritedProp(cloudSave.propertyId("CloudSaveData", "updatedAt")) },
          { name: "CloudSaveData" }
        ),
      ],
    }),
  ],
});
