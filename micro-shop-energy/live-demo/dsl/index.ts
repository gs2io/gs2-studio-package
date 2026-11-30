import {
  defineOverlayDomainType,
  definePackage,
  defineUiComponent,
  dependencyPackage,
  instance,
  PT,
  UiItem,
  UiSource,
} from "gs2-studio-dsl";

import { jaEnField } from "../../../dsl/jaEnField";
import { liveDemoDependencies } from "../../../dsl/liveDemoDependencies";

import shopSurface from "../../dsl/dependency-surface.json";

import currencySurface from "../../../foundation-economy-currency/dsl/dependency-surface.json";

import energySurface from "../../../foundation-economy-energy/dsl/dependency-surface.json";

const shop = dependencyPackage(shopSurface);

const energy = dependencyPackage(energySurface);

const currency = dependencyPackage(currencySurface);

const WALLET_SLOT = 0;

const STAMINA = "stamina";

const PRODUCTS = [
  { id: "refill_small", recovery: 5, cost: 30 },
  { id: "refill_medium", recovery: 15, cost: 70 },
  { id: "refill_large", recovery: 40, cost: 100 },
] as const;

const EnergyProduct = defineOverlayDomainType("EnergyProduct", shop.overlay("EnergyProduct"), {
  properties: {
    cost: PT.int32().masterData().required(),
  },
  actionPropertyTransforms: [
    { targetProperty: shop.propertyId("EnergyProduct", "consumeActions"), mode: "replace", transformPackageId: currency.packageId, transformId: currency.transformId("WithdrawCurrency"), arguments: [
          { parameterName: "slot", source: { kind: "static", value: WALLET_SLOT } },
          // Set the optional payment policy explicitly so purchases accept the free balance without relying on an omitted argument.
          { parameterName: "paidOnly", source: { kind: "static", value: false } },
          {
            parameterName: "count",
            source: { kind: "domainProperty", propertyName: "cost" },
          },
        ] },
  ],
  localizedDisplay: {
    ja: {
      label: "スタミナ商品",
      description: "ライブデモで販売するスタミナ商品と、その回復量・価格です。",
    },
    en: {
      label: "Stamina product",
      description:
        "A stamina product the live demo sells, with what it refills and what it charges.",
    },
  },
  localizedProperties: {
      cost: jaEnField(
        "価格",
        "Price",
        "この商品を購入するときに消費する無償通貨の量です。",
        "Free currency spent to buy this product.",
        { ja: "通貨", en: "currency" }
      ),
    },
});

export const microShopEnergyDemo = definePackage({
  id: "micro-shop-energy-demo",
  version: "0.0.2",
  display: {
    ja: {
      label: "スタミナショップ（デモデータ）",
      description: "ライブデモ用に、スタミナ商品の品揃えと価格を揃えます。",
    },
    en: {
      label: "Stamina Shop (demo data)",
      description:
        "Supplies the stamina products the live demo sells and what each charges.",
    },
  },
  dependencies: liveDemoDependencies(
    shop.packageId,
    energy.packageId,
    currency.packageId,
    "foundation-economy-energy-demo",
    "foundation-economy-currency-demo",
    "micro-shop-currency"
  ),
  domainTypes: [EnergyProduct],
  instances: [
    instance(EnergyProduct, PRODUCTS[0].id, {
    [shop.propertyId("EnergyProduct", "energy")]: STAMINA,
    [shop.propertyId("EnergyProduct", "recoveryValue")]: PRODUCTS[0].recovery,
    cost: PRODUCTS[0].cost,
  }),
    instance(EnergyProduct, PRODUCTS[1].id, {
    [shop.propertyId("EnergyProduct", "energy")]: STAMINA,
    [shop.propertyId("EnergyProduct", "recoveryValue")]: PRODUCTS[1].recovery,
    cost: PRODUCTS[1].cost,
  }),
    instance(EnergyProduct, PRODUCTS[2].id, {
    [shop.propertyId("EnergyProduct", "energy")]: STAMINA,
    [shop.propertyId("EnergyProduct", "recoveryValue")]: PRODUCTS[2].recovery,
    cost: PRODUCTS[2].cost,
  }),
  ],
  uiComponents: [
    defineUiComponent(EnergyProduct, {
  items: [
    UiItem.templateLabel("OfferLabel", "+{recovery} stamina for {cost} coins", { recovery: UiSource.prop("recoveryValue"), cost: UiSource.prop("cost") }, { name: "EnergyProduct" }),
  ],
}),
  ],
});
