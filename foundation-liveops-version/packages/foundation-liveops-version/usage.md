# foundation-liveops-version

A version check before a player plays: the terms of service a player must accept (`AgreementVersion`) and the
versions a client reports, such as its app and asset versions (`EmbeddedVersion`). A player who passes the check is
signed in as the GS2-Identifier user that the `VersionGate` row names.

## In the DSL

- Author the one `VersionGate` row, with `grn:gs2::{ownerId}:identifier:user:<name>` in its `assumeUserId`.
- Author an `AgreementVersion` or `EmbeddedVersion` row for each version the game checks. An `EmbeddedVersion` is
  checked without a signature: GS2 takes the version the client reports as it is.
- Author a `Maintenance` row for each maintenance window ([Maintenance](#maintenance)).
- The package depends on `foundation-economy-schedule`, whose `Schedule` rows hold the maintenance periods.

## The user a passing player becomes

The user `assumeUserId` names must exist before the check runs. This is the one GS2-Identifier user a game with this
package creates; the rule against creating Identifier users for the game otherwise stands.

- Attach no security policy to it, and create no client (no `GS2::Identifier::Identifier`) for it.
- Create it with a GS2-Deploy stack holding that single resource, and send it with
  `"<GS2 Studio>" deploy up --stack <name> --template <file>`:

  ```yaml
  GS2TemplateFormatVersion: "2019-05-01"
  Resources:
    IdentifierPassedUser:
      Type: GS2::Identifier::User
      Properties:
        Name: <name>
        Description: Who a player passing the version check is signed in as; it holds no policy
  ```

  The package's live demo creates the same user as `IdentifierPassedUser` in
  `foundation-liveops-version/live-demo/client-stack.yaml` of `github:gs2io/gs2-studio-package`. The other resources
  of that stack, a client and its policies, are the demo's own and not for a game.

## In the game

- Place an `AgreementVersionHandler` whose `_id` is the `AgreementVersion` row id. The row's `exists` is true once
  the player has answered, `status` says how (`accept` or `reject`), and `acceptedMajor`, `acceptedMinor` and
  `acceptedMicro` are the version answered.
- Use the package's `AgreementVersionAcceptButton` (surface key `AcceptButton`) below that handler to accept the
  terms, and `AgreementVersionRejectButton` (`RejectButton`) to reject an optional one; do not write the call. Both
  record the version the row currently publishes (`currentMajor`, `currentMinor`, `currentMicro`). GS2 refuses to
  reject a row whose `required` is `required`. The handler follows the result: do not call `Invalidate()` or
  `Reload()` after it.
- The version check itself (GS2's `CheckVersion`, which signs a passing player in as the `VersionGate` row's user)
  has no button or generated method; call it through the GS2 SDK from the game's code.

## Checking the version on every API call

With the `VersionGate` row's `enforceOnAllRequests` on, GS2 checks the reported versions on every API call made with a
player's access token, not only in the version check. Raising an `EmbeddedVersion` row's error version then stops
players already signed in at their next call, instead of at their next sign-in. Omitted, it is off.

- Only `EmbeddedVersion` rows are enforced this way; `AgreementVersion` rows are checked only in the version check.
- One GS2-Version namespace of a GS2 project can turn it on; GS2 refuses to turn it on for a second.
- The version check returns a proof of the versions the client reported, which the SDK sends with later calls. A
  call is refused when a reported version is at or below a row's error version, and also when it carries no usable
  proof: the player has not passed the version check, or the proof is older than its 7 days. Calls of GS2-Version
  itself are never refused.
- Set `enforcementExemptSecurityPolicyId` to a GS2-Identifier security policy, as
  `grn:gs2::{ownerId}:identifier:securityPolicy:<name>`, that allows the calls a client makes before the version
  check, such as signing in. Those calls are neither checked nor stopped by a maintenance.
- A refused call fails with status 426, which the SDK raises as `UpgradeRequiredException`. The error code is
  `version.versionProof.<row id>.error.outdated` for an outdated version, so send the player to the update, and
  `version.versionProof.<row id>.error.required` for a missing proof, so run the version check again.

## Maintenance

A `Maintenance` row stops the project's API calls while its `schedule`, a `Schedule` row of
`foundation-economy-schedule`, is open. It works whether `enforceOnAllRequests` is on or off.

- Author the period as a `Schedule` row and set the `Maintenance` row's `schedule` to its id. Deleting the row or
  closing the period ends the maintenance.
- Omit `denySecurityPolicyId` to stop every call, or set it to a GS2-Identifier security policy, as
  `grn:gs2::{ownerId}:identifier:securityPolicy:<name>`, that denies the calls to stop.
- `allowUserIds` lists up to 100 user ids the maintenance does not stop, such as QA accounts.
- Calls that `enforcementExemptSecurityPolicyId` allows and the calls of GS2-Version itself are never stopped, so a
  player can still sign in and run the version check during a maintenance.
- A stopped call fails with status 426 and the error code `version.maintenance.<row id>.error.maintenance`, which the
  SDK raises as `MaintenanceException`, a kind of `UpgradeRequiredException`: catch it before the update handling.
- The version check's result lists the maintenances in progress (`maintenances`: the row id, its `metadata`, whether
  it stops every call, and when it ends). Use `metadata` for the notice the game shows.
