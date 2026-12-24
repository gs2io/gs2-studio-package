# micro-shop-subscription

Subscriptions sold on the App Store and Google Play, such as a monthly pass, in the GS2 Money2 namespace
`Subscription`. Each `StoreSubscription` row is one subscription product: GS2 pulls the row's `renewalTrigger`, a
trigger of `foundation-economy-schedule`, for the period the player holds it, and the row's `status` and `expiresAt`
show the player's subscription.

## The trigger's start time

`triggerStartMode` of a `StoreSubscription` row says what happens to the start time of the trigger when GS2 pulls it
again: at every notice the store sends about a continuing subscription (a renewal, but also turning automatic renewal
off), and whenever the game assigns the receipt again, such as when purchases are restored.

- `renew`, the default when the row leaves it empty, moves the start to the time of the update. Anything counted from
  the start of the trigger's period starts over, such as the idle time of a GS2-Idle category whose idle period is a
  schedule of this trigger: rewards not received by then are lost.
- `keep` leaves the start as it is and only extends the expiration while the subscription continues. An update up to 24
  hours after the trigger expired still counts as continuing, unless GS2 has removed the trigger by then.

In both modes GS2 removes the trigger when it handles a notice or a receipt while the player holds no active subscription
of the product: when the subscription ends, when its period ran out over a failed payment or a pause, or when another
player takes it over. What was counted over the trigger's period is lost then, and a later renewal starts a new period.

## Store settings

The package ships the one `SubscriptionStore` row, `subscriptionstore`, which the namespace is made from. Its store
settings are empty, so GS2 cannot assign a subscription bought on either store to a player. Before selling, set the
settings of each store the game sells on in an overlay of the row:

```ts
overlayInstance(subscription.type("SubscriptionStore"), "subscriptionstore", {
  overrides: {
    appleAppStoreBundleId: "com.example.game",
    appleAppStoreIssuerId: "57246542-96fe-1a63-e053-0824d011072a",
    appleAppStoreKeyId: "2X9R4HXF34",
    appleAppStorePrivateKeyPem: secret("APP_STORE_PRIVATE_KEY"),
    googlePlayPackageName: "com.example.game",
    googlePlayPublicKey: "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...",
  },
})
```

- App Store: GS2 asks the App Store Server API for a subscription's state when it assigns it, takes it over to another
  player, and handles the App Store's notifications. Set the bundle ID and an In-App Purchase key, made in Users and
  Access > Integrations > In-App Purchase in App Store Connect: its issuer ID, its key ID, and the `.p8` file
  downloaded when it was made.
- The private key is a secret: give it by name, as `secret("<NAME>")` from `gs2-studio-dsl` (GS2 Studio 2026.12.37 or
  later), as above, and never write the value in the DSL or import it from the file. In the Studio table, the key
  button of the cell's editor turns the cell into a secret. The project's files and the deploy templates then hold the
  name only, and the generated code has no value of this row.
- Whoever deploys gives GS2 the key's value, as section 12 of the DSL's `docs/LLM.md` says: the whole `.p8` file with
  its line breaks. GS2 cannot read the key without them, and deploy does not catch it, so assigning a subscription
  fails.
- A key an earlier version of the project wrote in the DSL stays in the repository's history: revoke it in App Store
  Connect and make a new one.
- Google Play: set `googlePlayPackageName`, the app's package name, and `googlePlayPublicKey`, the license key (a Base64
  string) in the app's Monetization setup in Play Console. Set both: GS2 verifies the receipt's signature with the key
  when it assigns a subscription or takes it over to another player, and refuses it while the key is empty. The key is
  public, not a secret.
- GS2 asks Google Play for a subscription's state, and acknowledges a new purchase, with its own service account. In
  Play Console, Users and permissions, invite GS2's service account of the region the project deploys to,
  `api-access@gs2-{region}-live.iam.gserviceaccount.com` (such as
  `api-access@gs2-ap-northeast-1-live.iam.gserviceaccount.com`), and give it "View financial data" and "Manage orders
  and subscriptions" for this app only, the permissions Google asks for to use the Google Play Billing APIs. The second
  one also allows refunds and cancellations, so ask the user before granting it.
- Leave the settings of a store the game does not sell on empty.

## Store notifications

Renewals, cancellations and refunds reach GS2 as the stores' notifications. Set them in each store, with `{region}`
the region the project deploys to and `{ownerId}` the GS2 owner ID:

- App Store Connect, App Store Server Notifications version 2, for both the production and the sandbox server:
  `https://money2.{region}.gen2.gs2io.com/{ownerId}/Subscription/AppleAppStore/notification`.
- Play Console, real-time developer notifications, topic name: `projects/gs2-{region}-live/topics/topic-google-play`.
  GS2 delivers a notification to the namespace whose `googlePlayPackageName` is the notification's package name.

A test notification from either store shows only that the notification is sent: GS2 does not ask the store for a
subscription's state then. Check the key and the permissions by buying a subscription as below.

## Testing

GS2 assigns no subscription from a fake receipt, so the namespace refuses them. Test subscriptions with the App Store
sandbox or Google Play license testers, with the same store settings as production.
