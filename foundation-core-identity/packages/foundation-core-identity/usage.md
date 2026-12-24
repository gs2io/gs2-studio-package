# foundation-core-identity

Player accounts, kept by GS2-Account in the namespace `Account`, and transfer codes: an ID and a password a player
registers to take the account over on another device or browser. A `TransferCode` row is the player's transfer
code; a `TakeOverSetting` row is one OpenID Connect sign-in (a GS2 take-over type model), for taking over with Apple
or Google.

## In the DSL

- The package ships two `TakeOverSetting` rows: `apple` (`type: 0`) and `google` (`type: 1`). Their `clientId`,
  the `clientSecret` of `google` and the Apple keys of `apple` are the placeholder `dummy`, and they deploy as they are.
- Before the game is released, give each of them the game uses its own settings, and remove each the game does not use,
  in `overlayInstances: [...]`:
  - `overlayInstance(identity.type("TakeOverSetting"), "apple", { overrides: { clientId: "<id>", ... } })`
  - `overlayInstance(identity.type("TakeOverSetting"), "google", { suppressed: true })`
- `clientSecret` of `google` and `applePrivateKeyPem` of `apple` are secrets: give them by name, as `secret("<NAME>")`
  from `gs2-studio-dsl` (GS2 Studio 2026.12.37 or later), and never write the value in the DSL or import it from a
  file. Whoever deploys gives GS2 the values, as section 12 of the DSL's `docs/LLM.md` says. For example:

  ```ts
  overlayInstance(identity.type("TakeOverSetting"), "apple", {
    overrides: {
      clientId: "com.example.game.signin",
      appleTeamId: "A1B2C3D4E5",
      appleKeyId: "2X9R4HXF34",
      applePrivateKeyPem: secret("APPLE_PRIVATE_KEY"),
    },
  }),
  overlayInstance(identity.type("TakeOverSetting"), "google", {
    overrides: {
      clientId: "1234567890-abc.apps.googleusercontent.com",
      clientSecret: secret("GOOGLE_CLIENT_SECRET"),
    },
  }),
  ```

  Leave the `clientSecret` of `apple` empty: GS2 makes Apple's from the private key. The value of
  `APPLE_PRIVATE_KEY` is the whole `.p8` file, line breaks included. In the Studio table, the key button of the cell's
  editor turns the cell into a secret.
- `doneEndpointUrl` is the page a sign-in in the browser ends on, which GS2 opens with the `id_token` in the query. Leave
  it empty unless the game has a page of its own: GS2 then opens its own page. A sign-in through the platform's own
  dialog never opens it.
- Settings that differ between development and the released game take `byProfile({ development: "<value>", release:
  "<value>" })` (GS2 Studio 2026.12.28 or later). `project check --release` and the `--release` of `deploy` and `sync`
  refuse a release build that still holds `dummy` in any of them.
- GS2 refuses an ID-and-password transfer code for a `type` that has a `TakeOverSetting` row: registering one fails
  with `account.takeOver.takeOver.error.create.deny`. Types `0` and `1` are for Apple and Google only.
- Use type `1024` for ID-and-password codes: the package's `TRANSFER_CODE_TAKE_OVER_TYPE`, which the live demo uses.
  Do not add a `TakeOverSetting` row with that type.
- The namespace keeps the account's password when it is taken over (`changePasswordIfTakeOver: false`), so the
  credentials the issuing device saved still work afterwards.
- The package ships the one `AccountNamespaceSetting` row, `accountnamespacesetting`, which the namespace is made
  from. Do not suppress it: without it deploy stops, as the namespace has no row to be made from.

## Account deletion

App stores require a game with accounts to let players delete theirs from the app. The three account deletion
settings of the `accountnamespacesetting` row decide it: while all three are empty, as the package ships them, GS2
refuses deletion requests, and setting any of them makes GS2 accept them. Choose `cleanUserDataScope`, the user data
deleted when the grace period ends:

```ts
overlayInstance(identity.type("AccountNamespaceSetting"), "accountnamespacesetting", {
  overrides: {
    cleanUserDataScope: "projectExceptMoney",
    gracePeriodMinutes: 30 * 24 * 60,
    loginDuringGracePeriod: "reject",
  },
})
```

- `cleanUserDataScope`: `account` deletes GS2-Account's data only, `project` every service of the project, and
  `projectExceptMoney` every service but paid currency (GS2-Money and GS2-Money2), whose records you may have to keep.
- `gracePeriodMinutes`: minutes from the request until the deletion, during which the request can be cancelled. Empty
  means 43200 (30 days); at most 131400.
- `loginDuringGracePeriod`: `reject` refuses a sign-in to an account waiting for deletion, `cancel` cancels the request
  and signs the player in. Empty means `reject`.
- GS2 fills an empty setting with its default once any of the three is set: either of the last two alone also turns
  deletion on, with the scope `account`. To stop accepting requests, empty all three.
- No type of the package has a button for it. Request and cancel through the GS2 SDK from the game's code, with
  `accounts` as `gs2.Account.Namespace("Account")`:
  - Requesting, signed in: `var me = await accounts.Me(session).RequestDeletionAsync()`; the
    `DeletionScheduledAt` of `await me.ModelAsync()` is when the account is deleted, in Unix milliseconds.
  - Cancelling, during the grace period: `await accounts.Account(userId).CancelDeletionAsync(password)`.
  - With `reject`, signing in to an account waiting for deletion fails with `AccountAuthenticationRefusedException`.
    A banned account fails with it too: an empty `BanStatuses` with `Item.DeletionScheduledAt` above 0 tells a
    waiting deletion and says until when. Offer the player to cancel it or to start over with a new account.

## In the game

- No type of the package holds the account itself. When the game needs the time the account was made (`CreatedAt`) or
  will be deleted (`DeletionScheduledAt`), keep the answer of the sign-in, both in Unix milliseconds:
  `var signedIn = await gs2.Account.Namespace("Account").Account(userId).AuthenticationAsync(password); var account =
  await signedIn.ModelAsync();`. Signing in with a saved account does not put it in the SDK's cache, so the `ModelAsync()`
  of `Me(session)` alone can return `null`.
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
