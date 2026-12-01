# foundation-liveops-version

A version check before a player plays: the terms of service a player must accept (`AgreementVersion`) and the
versions a client reports, such as its app and asset versions (`EmbeddedVersion`). A player who passes the check is
signed in as the GS2-Identifier user that the `VersionGate` row names.

## In the DSL

- Author the one `VersionGate` row, with `grn:gs2::{ownerId}:identifier:user:<name>` in its `assumeUserId`.
- Author an `AgreementVersion` or `EmbeddedVersion` row for each version the game checks.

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
