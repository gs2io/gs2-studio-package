# micro-liveops-serial-code

Codes players type to receive the rewards of a campaign, kept by GS2-SerialKey in the namespace `SerialCode`. A
`SerialCodeCampaign` row is one campaign (a GS2 campaign model; its id is the campaign name) and holds its rewards. The
package deploys the namespace and the campaigns, and redeems a code for its campaign's rewards: the GS2-Exchange
namespace `SerialCodeRedemption`, whose one rate model `redeem` names no code and no campaign, and a GS2-Limit namespace
of the same name that counts each code once per player.

## In the DSL

- The package ships no campaign. Author one `SerialCodeCampaign` row per campaign, with its rewards in
  `acquireActions`, such as
  `instance(serialCode.type("SerialCodeCampaign"), "WELCOME2026", { enableCampaignCode: true, acquireActions: [...] })`,
  or an overlay whose `actionPropertyTransforms` append them, as the live demo pays free coins.
- The codes themselves are not in the DSL. GS2 issues serial codes for a campaign with an issue job (GS2's issue API).
  Each issued code is redeemed once, by one player, for the rewards of its campaign.
- With `enableCampaignCode` on, every player can redeem the campaign id as a code shared by all, once each. With it
  off, the campaign id pays no rewards, and only the codes issued for it redeem. A code is at most 48 characters, so a
  campaign id longer than that cannot be redeemed. A campaign without rewards cannot be redeemed: GS2 refuses it and
  uses nothing.
- The campaign ids are in the GS2-SerialKey master data only. A client cannot list campaigns, and the rate model
  `redeem` names none. Of the Unity code GS2 Studio generates, only
  `Generated/Handlers/SerialCodeCampaign.showroom.json` and `Assets/GS2Studio/AGENTS.md` name them, and a Unity build
  leaves both out.
- GS2 pays a campaign's rewards only in the transaction that uses the same code for the same player, exchanged with
  count 1 from an `immediate` rate model; the package's rate model is one. To redeem in a rate model of your own (to
  add a cost or a check), put the transforms `UseSerialCode`, `CountSerialCodeRedemption` and `AcquireCampaignReward`
  with the same `code` in one `immediate` rate model, in a namespace with `transactionSettingV2()`, and exchange it with
  count 1. `CountSerialCodeRedemption` is what keeps a campaign id redeemed as a shared code to once per player, as
  GS2-SerialKey does not use it up; it counts in the package's counter, so a code redeemed in your rate model is also
  redeemed for the package's. GS2 refuses an `await` rate model holding the reward when it is exchanged. The rewards
  must not write what the rate model's consume actions write (the same counter or the same stamina, for one): GS2
  refuses a transaction that writes one twice.
- `UseSerialCode` (`code`) uses a code of any campaign of the namespace; on its own, it accepts a campaign id whatever
  `enableCampaignCode` says and pays nothing, so give a campaign whose codes you issue an id players cannot guess.
  `VerifySerialCodeActive` (`campaign`, `code`) passes while `code` is an unused code of `campaign` or is `campaign`'s
  own id. `RevertSerialCodeUse` (`code`) makes a used issued code usable again. `ClearSerialCodeRedemption` (`code`)
  clears the player's count of `code`, so a campaign id can be redeemed again; an issued code also needs
  `RevertSerialCodeUse`.

## In the game

- Redeem with the `SerialCodeRedemption` row's generated `Redeem`, the typed code in the exchange config entry `code`.
  A button's `config` takes values of the row, not text the player types, so no generated button redeems a code: call
  it from the game's code, as the live demo does
  (`micro-liveops-serial-code/live-demo/unity/Assets/Showroom/SerialCodeRedemptionRedeemPanel.cs` in
  `github:gs2io/gs2-studio-package`):
  `using var binder = await DefaultSerialCodeRedemptionBinderFactory.Instance.CreateAsync(new SerialCodeRedemptionId("serialcoderedemption"), gs2, session);`
  then `await binder.Redeem(new[] { new EzConfig { Key = "code", Value = code } });`. The binder types are in
  `GS2Studio.Generated.SerialCodeRedemption`, `gs2` and `session` are the `Gs2` of the scene's `Gs2ClientHolder` and the
  `GameSession` of its `Gs2GameSessionHolder`, and `EzConfig` is `Gs2.Unity.Gs2Exchange.Model.EzConfig`.
- The rewards arrive with the redemption: what the generated code shows of them (a wallet's balance, for one) updates
  without a reload.
- Trim the text and send only letters, digits, `.`, `_` and `-`, up to 48: the code names a GS2-Limit counter, and GS2
  keeps codes of up to 48 characters.
- A code GS2 does not know fails with `Gs2.Gs2SerialKey.Exception.CodeNotFoundException`, an issued code someone has
  used with `Gs2.Gs2SerialKey.Exception.AlreadyUsedException`, and a code the player has redeemed with
  `Gs2.Gs2Limit.Exception.OverflowException`. Codes are case sensitive.
- Whether the player has redeemed a code: the counter named by the code, in the limit `redeemed` of the GS2-Limit
  namespace `SerialCodeRedemption`, is 1 (the live demo reads it with `Gs2LimitRestClient.GetCounterAsync`; a counter
  not found means not redeemed).

## From 0.0.2

- A game that redeems codes through an exchange of its own keeps working. To pay a campaign's rewards, set them on the
  campaign and redeem with `Redeem`. Once 0.0.3 is deployed, a client can call the package's exchange: a game that
  keeps its own redeem rate model counts with `CountSerialCodeRedemption` there, or a shared code redeems once in each.
  A rate model named after a code shows the code to every client that lists the rate models of its namespace: delete
  such rate models once the campaigns hold their rewards.
- A type of the game's own named `SerialCodeRedemption`, as the 0.0.2 live demo had, collides in the generated code
  with the package's: rename it, or overlay the package's type as the live demo does.
