# micro-shop-subscription

Subscriptions sold on the App Store and Google Play, such as a monthly pass, in the GS2 Money2 namespace
`Subscription`. Each `StoreSubscription` row is one subscription product: GS2 pulls the row's `renewalTrigger`, a
trigger of `foundation-economy-schedule`, for the period the player holds it, and the row's `status` and `expiresAt`
show the player's subscription.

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
- Google Play: GS2 asks Google Play for a subscription's state with its own service account, by the package name. Set
  `googlePlayPackageName`, and give the app access in Play Console to GS2's service account of the region the project
  deploys to, `api-access@gs2-{region}-live.iam.gserviceaccount.com` (such as
  `api-access@gs2-ap-northeast-1-live.iam.gserviceaccount.com`). Subscriptions need no license key.
- Leave the settings of a store the game does not sell on empty.

## Store notifications

Renewals, cancellations and refunds reach GS2 as the stores' notifications. Set them in each store, with `{region}`
the region the project deploys to and `{ownerId}` the GS2 owner ID:

- App Store Connect, App Store Server Notifications version 2, for both the production and the sandbox server:
  `https://money2.{region}.gen2.gs2io.com/{ownerId}/Subscription/AppleAppStore/notification`.
- Play Console, real-time developer notifications, topic name: `projects/gs2-{region}-live/topics/topic-google-play`.
  GS2 delivers a notification to the namespace whose `googlePlayPackageName` is the notification's package name.

## Testing

GS2 assigns no subscription from a fake receipt, so the namespace refuses them. Test subscriptions with the App Store
sandbox or Google Play license testers, with the same store settings as production.
