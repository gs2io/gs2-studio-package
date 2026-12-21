# micro-shop-exchange

Trades of what a player gives for what the player gets, in the GS2-Exchange namespace `Exchange`: an event exchange,
spending gacha pity points, a selection ticket, a one-time choice, or using up an item. Each `ExchangeRate` row is one
rate model. Exchanging it checks the row's `verifyActions`, runs its `consumeActions` and grants its `acquireActions`,
all in one GS2 transaction: when a check or a cost is refused, the player gets nothing.

## In the DSL

- The package ships no rate, and its rates send no action of their own: a row's three action lists are all it does.
  Fill them in an overlay of `ExchangeRate` with `actionPropertyTransforms`, calling the transforms of the packages
  that own what is given and received.
- Every row gets the overlay's transforms, and one overlay attaches one transform to each list. To mix kinds of
  exchange, give each list one transform of the game's package whose delegation outputs call the transforms the kinds
  need, each output with a condition, so that a row gets only the outputs whose properties it sets
  (`gs2-studio-dsl` reference, "Bundling several actions"). The game below uses `foundation-economy-inventory`,
  `foundation-economy-limit`, `foundation-economy-character` and `foundation-economy-energy`:

  ```ts
  const ref = (packageId: string, transformId: string) => ({ transformPackageId: packageId, transformId });
  const param = (sourceParameter: string) => ({ kind: "parameter" as const, sourceParameter });

  const ExchangeCondition = defineActionTransform("ExchangeCondition", {
    category: "verify",
    parameters: {
      requiredItem: { type: PT.ref(inventory.type("Item")), required: false },
      staminaAtMost: { type: PT.int32(), required: false },
    },
    outputs: [
      {
        kind: "delegation",
        target: ref(inventory.packageId, inventory.transformId("VerifyItemCountReached")),
        conditions: [{ sourceParameter: "requiredItem", operator: "neq", value: "" }],
        arguments: { itemName: param("requiredItem"), count: { kind: "static", value: 1 } },
      },
      {
        kind: "delegation",
        target: ref(energy.packageId, energy.transformId("VerifyEnergyValueAtMost")),
        // Holds for every int32: only a row that leaves staminaAtMost empty gets no check.
        conditions: [{ sourceParameter: "staminaAtMost", operator: "gte", value: -2147483648 }],
        arguments: { energy: { kind: "static", value: "stamina" }, value: param("staminaAtMost") },
      },
    ],
  });

  const ExchangeCost = defineActionTransform("ExchangeCost", {
    category: "consume",
    parameters: {
      costItem: { type: PT.ref(inventory.type("Item")), required: false },
      costCount: { type: PT.int32(), required: false },
      choiceCounter: { type: PT.ref(limit.type("UsageLimitCounter")), required: false },
    },
    outputs: [
      {
        kind: "delegation",
        target: ref(inventory.packageId, inventory.transformId("ConsumeItem")),
        conditions: [{ sourceParameter: "costCount", operator: "gt", value: 0 }],
        arguments: { itemName: param("costItem"), count: param("costCount") },
      },
      {
        kind: "delegation",
        target: ref(limit.packageId, limit.transformId("CountUpUsageLimit")),
        conditions: [{ sourceParameter: "choiceCounter", operator: "neq", value: "" }],
        arguments: {
          limit: { kind: "static", value: "once" },
          counter: param("choiceCounter"),
          countUpValue: { kind: "static", value: 1 },
          maxValue: { kind: "static", value: 1 },
        },
      },
    ],
  });

  const ExchangeReward = defineActionTransform("ExchangeReward", {
    category: "acquire",
    parameters: {
      rewardItem: { type: PT.ref(inventory.type("Item")), required: false },
      rewardItemCount: { type: PT.int32(), required: false },
      rewardCharacter: { type: PT.ref(character.type("Character")), required: false },
      staminaRecovery: { type: PT.int32(), required: false },
    },
    outputs: [
      {
        kind: "delegation",
        target: ref(inventory.packageId, inventory.transformId("AcquireItem")),
        conditions: [{ sourceParameter: "rewardItemCount", operator: "gt", value: 0 }],
        arguments: { itemName: param("rewardItem"), count: param("rewardItemCount") },
      },
      {
        kind: "delegation",
        target: ref(character.packageId, character.transformId("AcquireCharacter")),
        conditions: [{ sourceParameter: "rewardCharacter", operator: "neq", value: "" }],
        arguments: { character: param("rewardCharacter"), count: { kind: "static", value: 1 } },
      },
      {
        kind: "delegation",
        target: ref(energy.packageId, energy.transformId("RecoveryEnergy")),
        conditions: [{ sourceParameter: "staminaRecovery", operator: "gt", value: 0 }],
        arguments: { energy: { kind: "static", value: "stamina" }, value: param("staminaRecovery") },
      },
    ],
  });

  const ExchangeRate = defineOverlayDomainType("ExchangeRate", exchange.overlay("ExchangeRate"), {
    properties: {
      requiredItem: PT.ref(inventory.type("Item")),
      costItem: PT.ref(inventory.type("Item")),
      costCount: PT.int32(),
      choiceCounter: PT.ref(limit.type("UsageLimitCounter")),
      rewardItem: PT.ref(inventory.type("Item")),
      rewardItemCount: PT.int32(),
      rewardCharacter: PT.ref(character.type("Character")),
      staminaRecovery: PT.int32(),
      staminaAtMost: PT.int32(),
    },
    actionPropertyTransforms: prop => [
      {
        targetProperty: "verifyActions",
        mode: "append",
        transform: ExchangeCondition,
        arguments: [
          { parameterName: "requiredItem", source: prop("requiredItem") },
          { parameterName: "staminaAtMost", source: prop("staminaAtMost") },
        ],
      },
      {
        targetProperty: "consumeActions",
        mode: "append",
        transform: ExchangeCost,
        arguments: [
          { parameterName: "costItem", source: prop("costItem") },
          { parameterName: "costCount", source: prop("costCount") },
          { parameterName: "choiceCounter", source: prop("choiceCounter") },
        ],
      },
      {
        targetProperty: "acquireActions",
        mode: "append",
        transform: ExchangeReward,
        arguments: [
          { parameterName: "rewardItem", source: prop("rewardItem") },
          { parameterName: "rewardItemCount", source: prop("rewardItemCount") },
          { parameterName: "rewardCharacter", source: prop("rewardCharacter") },
          { parameterName: "staminaRecovery", source: prop("staminaRecovery") },
        ],
      },
    ],
  });
  ```

  Register the three transforms in `actionTransforms` and the overlay in `domainTypes`. Each kind of exchange is then
  a row that sets its properties:

  - Event exchange, 10 event medals for a potion while the player holds the event pass:
    `instance(ExchangeRate, "event_potion", { requiredItem: "event_pass", costItem: "event_medal", costCount: 10, rewardItem: "potion", rewardItemCount: 1 })`.
  - Gacha pity: the gacha grants a pity point with each draw (`micro-shop-character-gacha`'s `drawAcquireActions`,
    `AcquireItem` of `pity_point`; an offer of the gacha grants the points of all its draws in its own
    `acquireActions`), and one row per character the points buy:
    `instance(ExchangeRate, "pity_knight", { costItem: "pity_point", costCount: 200, rewardCharacter: "knight" })`.
  - Selection ticket, one row per character the ticket can be traded for:
    `instance(ExchangeRate, "ticket_knight", { costItem: "ssr_ticket", costCount: 1, rewardCharacter: "knight" })`.
  - One-time choice of a first character: every candidate row counts up the same counter, whose maximum is 1, so once
    one of them is exchanged GS2 refuses them all. It needs a `UsageLimit` row `once` (`resetType: "notReset"`) and a
    `UsageLimitCounter` row `starter_choice` with `limit: "once"`:
    `instance(ExchangeRate, "starter_knight", { choiceCounter: "starter_choice", rewardCharacter: "knight" })`, and
    the same for each other candidate.
  - Using up an item, a drink that recovers 100 stamina, of a stamina that may overflow up to 200:
    `instance(ExchangeRate, "drink", { costItem: "drink", costCount: 1, staminaRecovery: 100, staminaAtMost: 100 })`.
    `staminaAtMost` (200 minus the 100 it recovers) refuses the drink while the stamina is above 100, so that no
    recovery is cut off at the 200 and the drink is not used up for less (`VerifyEnergyValueAtMost` is in
    `foundation-economy-energy` 0.0.4 and later). The check is not multiplied by `count`: keep the drink to one per
    exchange (below).
- The namespace is made from the package's one `ExchangeShop` row, `exchangeshop`: do not suppress it, or the exchange
  is not deployed. Its `exchangeScriptId` runs a script before each exchange (below).
- Do not sell for real money here: verify no store receipt in a rate's actions. GS2-Exchange multiplies a rate's
  actions by `count`, but a receipt verification counts once, so a rate that verifies a receipt would grant `count`
  times its rewards for one payment. A receipt in any rate also makes the generated `Exchange` of every
  `ExchangeRate` row take the in-app purchase arguments (the store product ID, and `ExchangeWithFakeReceipt` beside
  it), because the game's code is generated per type, and leaves the package's `ExchangeButton`, which passes no store
  product ID, out of generation with a warning. Sell for real money with `micro-shop-bundle`.

## In the game

- Exchange with the generated `Exchange(count, config)` of an `ExchangeRateBinder` (below an `ExchangeRateHandler`
  whose `_id` is the row id), or the package's `ExchangeRateExchangeButton`, which exchanges once.
- `count` exchanges that many times in one transaction: GS2-Exchange multiplies every cost and reward of the rate by
  it. `VerifyItemCountReached` is not multiplied: it checks the same count whatever `count` is. A one-time choice
  exchanged with `count` 2 counts its counter up by 2, which is over its maximum of 1, so GS2 refuses it.
- To show a row's cost or reward, give the property `.assetDelivery()` in the overlay: the game reads it from the
  row's asset. An action list cannot be shown.

## Checking an exchange with a script

A check the actions cannot make, such as keeping a row to one per exchange, goes in a GS2-Script script that
GS2-Exchange runs before the exchange.

1. Write the script in the game's package (a `GS2.script.Namespace` and its `GS2.script.Script` resource).
2. Set its GRN on the package's one `ExchangeShop` row:
   `overlayInstance(exchange.type("ExchangeShop"), "exchangeshop", { overrides: { exchangeScriptId: scriptGrn("Game", "ExchangeCheck") } })`.
   While `exchangeScriptId` is empty, no script runs.

GS2 runs the one script before every exchange of the namespace, whichever row is exchanged. Tell the rows apart by
`args.rateModel.name`, the row's id, and permit the rows the script does not check as they are.

- `args.rateModel.name` is the row's id, `args.count` the count the exchange was called with, `args.userId` the player
  and `args.config` the list of `{ key, value }` entries the exchange sends.
- It sets `result = { permit = <true or false> }`. A refused exchange runs no action. `result` may also set `rate`,
  which multiplies the row's rewards; leave it out to grant them as they are.

The drink of the game above, `drink`, checks the stamina once whatever `count` is. This script refuses a count other
than 1 for it, so that the check is about one drink, and permits every other row:

```lua
result = { permit = args.rateModel.name ~= "drink" or args.count == 1 }
```
