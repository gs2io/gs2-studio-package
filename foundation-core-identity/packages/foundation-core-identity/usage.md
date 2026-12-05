# foundation-core-identity

Player accounts, kept by GS2-Account in the namespace `Account`, and transfer codes: an ID and a password a player
registers to take the account over on another device or browser. A `TransferCode` row is the player's transfer
code; a `TakeOverSetting` row is one OpenID Connect sign-in (a GS2 take-over type model), for taking over with Apple
or Google.

## In the DSL

- The package ships two `TakeOverSetting` rows: `apple` (`type: 0`) and `google` (`type: 1`). Their `clientId`,
  `clientSecret` and `doneEndpointUrl`, and the Apple keys of `apple`, are the placeholder `dummy`, and they deploy as
  they are.
- Before the game is released, give each of them the game uses its own settings, and remove each the game does not use,
  in `overlayInstances: [...]`:
  - `overlayInstance(identity.type("TakeOverSetting"), "apple", { overrides: { clientId: "<id>", ... } })`
  - `overlayInstance(identity.type("TakeOverSetting"), "google", { suppressed: true })`
- GS2 refuses an ID-and-password transfer code for a `type` that has a `TakeOverSetting` row: registering one fails
  with `account.takeOver.takeOver.error.create.deny`. Types `0` and `1` are for Apple and Google only.
- Use type `1024` for ID-and-password codes: the package's `TRANSFER_CODE_TAKE_OVER_TYPE`, which the live demo uses.
  Do not add a `TakeOverSetting` row with that type.
- The namespace keeps the account's password when it is taken over (`changePasswordIfTakeOver: false`), so the
  credentials the issuing device saved still work afterwards.

## In the game

- Sign in to the namespace `Account` (`Gs2StudioAccount.NamespaceName`, the value for
  `Gs2AutoLoginAction.accountNamespace`).
- Place a `TransferCodeHandler` with `_type` = `1024` to read the player's code: `registered` is true while the player
  has one, and `userIdentifier` is its ID. The password cannot be read back from GS2, so no row holds it: show it to
  the player once, when the game registers the code.
- No type of the package has a button. Registering, deleting and using a code go through the GS2 SDK from the game's
  code; GS2-Bind does not host `DeleteTakeOverSetting` or `DoTakeOver` at all. The live demo
  (`foundation-core-identity/live-demo/unity/Assets/Showroom/TransferCodePanel.cs` in `github:gs2io/gs2-studio-package`)
  does all three. There `gs2` and `session` are the `Gs2` of the scene's `Gs2ClientHolder` and the `GameSession` of its
  `Gs2GameSessionHolder`, and `accounts` is `gs2.Account.Namespace("Account")`:
  - Registering: `accounts.Me(session).TakeOver(1024).AddTakeOverSettingAsync(userIdentifier, password)`. GS2 refuses
    a second code of the same type (`TakeOverAlreadyExistsException`) and an ID another player holds
    (`TakeOverIdentifierAlreadyUsedException`). To replace a code, delete it first.
  - Deleting: `accounts.Me(session).DeleteTakeOverSettingAsync(1024)`.
  - Taking over, on the other device: `var account = await accounts.DoTakeOverAsync(1024, userIdentifier, password)`;
    the model of `await account.ModelAsync()` has the account's `UserId` and `Password`. Save them where the game keeps
    its account and sign in with them; the live demo saves them and reloads the page. A wrong password fails with
    `PasswordIncorrectException`, an ID no code has with `NotFoundException`.
- Taking over with Apple or Google (`AddTakeOverSettingOpenIdConnect`, `DoTakeOverOpenIdConnect`) has no button either
  and goes through the GS2 SDK too.
