# micro-liveops-serial-code

Codes players type to receive something, kept by GS2-SerialKey in the namespace `SerialCode`. A `SerialCodeCampaign`
row is one campaign (a GS2 campaign model; its id is the campaign name). The package deploys the namespace and the
campaigns, and gives transforms that use a code; the rewards and the exchange that redeems a code are the game's.

## In the DSL

- The package ships no campaign. Author one `SerialCodeCampaign` row per campaign, such as
  `instance(serialCode.type("SerialCodeCampaign"), "WELCOME2026", { enableCampaignCode: true })`.
- The codes themselves are not in the DSL. GS2 issues serial codes for a campaign with an issue job (GS2's issue API);
  each such code can be used once.
- GS2 also accepts a campaign's id typed as a code, by every player and any number of times, whatever
  `enableCampaignCode` says. Use it as a code shared by every player (the live demo's code is its campaign id), and
  give a campaign whose codes you issue an id players cannot guess.
- Redeem a code with an exchange of your own: a rate model whose consume actions include the transform `UseSerialCode`
  with `code` from the exchange's `config`, and whose acquire actions are the rewards, in a namespace with
  `transactionSettingV2()`, so that a refused code grants nothing. The live demo's rate model:
  `ActionProgram.transform(serialCode.packageId, serialCode.transformId("UseSerialCode"), [Arg.placeholder("code", "#{code}")])`
  as a consume action, and the player's `config` entry with the key `code` carries the code.
- A shared campaign code consumes nothing, so a player can redeem it again and again. Limit it per player in the same
  rate model: the live demo adds a consume action that counts a GS2-Limit counter up by 1 with `maxValue: 1`.
- `UseSerialCode` accepts a code of any campaign of the namespace. To accept only one campaign's codes, add the
  transform `VerifySerialCodeActive` (`campaign`, `code`), which passes while `code` is an unused code of `campaign`
  or is `campaign`'s own id. `RevertSerialCodeUse` (`code`) makes a used code usable again.

## In the game

- A button's `config` takes values of the row, not text the player types, so no generated button redeems a code. Redeem
  it from the game's code, as the live demo does
  (`micro-liveops-serial-code/live-demo/unity/Assets/Showroom/SerialCodeRedemptionRedeemPanel.cs` in
  `github:gs2io/gs2-studio-package`), where `gs2` and `session` are the `Gs2` of the scene's `Gs2ClientHolder` and
  the `GameSession` of its `Gs2GameSessionHolder`, and `EzConfig` is `Gs2.Unity.Gs2Exchange.Model.EzConfig`:
  `await gs2.Exchange.Namespace("<exchange namespace>").Me(session).Exchange().ExchangeAsync("<rate model>", 1,
  new[] { new EzConfig { Key = "code", Value = code } }, speculativeExecute: false)`, then `WaitAsync(true)` on the
  transaction it returns, when it returns one.
- If the game registers the exchange as a delegated action (`Gs2Exchange:RateModel.Exchange` with `count` 1), the
  generated method takes `EzConfig[]? config`, like `Deposit(config, duplicationAvoider)` of the live demo's
  `FreeDepositBinder`: call it from a script with the same `config`.
- The live demo trims the text and sends only letters, digits, `.`, `_` and `-` (up to 64), because the code is put
  into the exchange's actions.
- A code GS2 does not know fails with `Gs2.Gs2SerialKey.Exception.CodeNotFoundException`; the live demo's per-player
  limit fails with `Gs2.Gs2Limit.Exception.OverflowException` once the player has redeemed.
