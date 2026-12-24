# micro-social-referral

Friend referrals: a player enters the referral code of the friend who invited them, and when the referred player
reaches a milestone the game picks, both get a reward message in their inbox. The single `Referral` row holds the limit
and both sides' messages and rewards. The referral code is the referrer's GS2 user ID.

The package is not the operator's serial codes (`micro-liveops-serial-code`): a referral code belongs to a player, and
the reward goes to two players.

## How a referral goes

1. The referred player enters the code with the `Enter` operation of the `Referral` row, which exchanges the rate model
   `enter` of the GS2-Exchange namespace `Referral` with the code in the exchange config `referrer`. A GS2-Script checks
   the code first and refuses: a code that is not a lowercase user ID, the player's own code, a code of no account, the
   code of a player the referred player referred, the code of a player whose referrals reached `maxReferrals`, and any
   code once the player was referred, as well as an entry within 10 seconds of the player's last entry that passed
   those checks. When it lets the code in, GS2 records the referrer for the player, where no client can write.
2. The game puts the transform `SettleReferral` into the acquire actions of its milestone. When it runs for a player who
   was referred and has not settled, it counts the player and sends the player their message, and does the same for
   the referrer while the referrer is below the limit; a referrer at the limit gets nothing, and the referred player is
   paid all the same. In every other case it gives nothing and succeeds, so it does not stop the milestone. The one
   exception is two settlements that write the same data at once (two milestones of the player at the same moment, or two
   referred players of one referrer): GS2 refuses the transaction of the later one, milestone and all. When it is sent
   again, the milestone goes through and the settlement with it, unless the player is settled by then; a referrer who
   reached the limit meanwhile gets nothing.
3. Each player opens their message in the inbox (`foundation-liveops-inbox`) to receive the rewards, within
   `rewardExpireDays` days.

A referred player settles once. A referrer is paid for at most `maxReferrals` referrals; the code of a referrer at the
limit is refused.

The rewards can be farmed with accounts of one's own: each new account that enters a player's code and reaches the
milestone gets the referred player's reward once, and the player collects the referrer's reward up to `maxReferrals`
times. Pick a milestone that takes real play, and size both rewards to it.

## In the DSL

- The package ships the `Referral` row `referral` (it is single entry). Change its values with
  `overlayInstance(referral.type("Referral"), "referral", { overrides: { ... } })`:
  - `maxReferrals`: how many referrals of one player can settle, 1 or more. Keep it to 999: GS2-Friend holds 1,000
    players per player, the player's own referrer among them, and a referral settled beyond that is paid but gets no
    `ReferralFriend` row and no notice;
  - `rewardExpireDays`: the days the messages can be received, 1 to 365;
  - `refereeMessage` and `referrerMessage`: the text of each side's message, which cannot be empty.
- Give the rewards in an overlay of `Referral` with `actionPropertyTransforms`, appending to `refereeRewards` (the
  referred player's) and `referrerRewards` (the referrer's), and set the overlay's own properties in the same
  `overlayInstance`:

  ```ts
  const Referral = defineOverlayDomainType("Referral", referral.overlay("Referral"), {
    properties: {
      refereeCoins: PT.int32().masterData().required(),
      referrerCoins: PT.int32().masterData().required(),
    },
    actionPropertyTransforms: prop => [
      { targetProperty: "refereeRewards", mode: "append",
        ...currency.transformCall("DepositFreeCurrency", { slot: { kind: "static", value: 0 }, count: prop("refereeCoins") }) },
      { targetProperty: "referrerRewards", mode: "append",
        ...currency.transformCall("DepositFreeCurrency", { slot: { kind: "static", value: 0 }, count: prop("referrerCoins") }) },
    ],
  });
  ```

- A reward runs for the player who opens the message: write the player as `#{userId}`, as transforms do. A reward with
  any other placeholder would take its value from the client that opens the message. A message holds at most 100
  rewards, and its text at most 4096 bytes.
- A row that breaks these rules, or the limits of the row's values above, cannot be sent: every code entry fails with a
  server error that sending again does not fix, and every settlement gives nothing. Try a code entry after changing the
  row.
- Put `referral.transformProgram("SettleReferral", {})` into an acquire action list of the milestone, such as the
  `firstCompleteAcquireActions` of a quest, the `completeAcquireActions` of a mission, or the `acquireActions` of an
  exchange that ends the tutorial. Any transaction GS2 issues from master data can run it; a client cannot run it
  alone.
- Give the milestone's namespace `transactionSettingV2()`. With it, the settlement's counts and messages commit with the
  milestone and are dropped when its transaction fails, and a settlement that GS2 refuses takes the milestone with it
  (see above). Without it, they are written at once and stay even when the milestone fails afterwards.
- A settlement happens only when the transform runs after the code was entered. When the milestone happens once (the
  end of the tutorial), a player who passed it before entering a code would never settle. Choose one:
  - offer the code entry only before the milestone;
  - also put the transform into a milestone that repeats (a quest clear): once a player is settled, it gives nothing;
  - in addition to the milestone's transform, give the game its own GS2-Exchange rate model that settles. Its verify
    actions check that the player passed the milestone, and its acquire actions hold
    `referral.transformProgram("SettleReferral", {})`. Give its namespace `transactionSettingV2()` and let clients
    exchange it (leave `enableDirectExchange` on). The client exchanges it right after `Enter` succeeds. However often
    it is exchanged, a player who was not referred or has settled gets nothing.
    - The verify must read a state no client can write, such as `Gs2Mission:VerifyCompleteByUserId` on the
      milestone's mission, `micro-economy-mission`'s transform `VerifyMissionCounterReached` (0.0.7 and later) on a
      mission counter that only the milestone's transaction counts up, `Gs2Inventory:VerifySimpleItemByUserId` on an
      item the player gets only at the milestone, or `Gs2Experience:VerifyRankByUserId` on a rank the milestone
      raises. Do not verify a GS2-Limit counter (any client counts up its own counters with `CountUp`, and passes the
      maximum itself), nor other states a client writes for itself, such as GS2-Friend follows or GS2-Formation forms.
      Without such a verify, any player could settle at once, right after entering a code, without playing to the
      milestone.
    - Keep `SettleReferral` in the milestone too. For a player who enters the code before the milestone, the verify
      refuses the exchange right after `Enter`, which is the expected answer, and the milestone settles them later.
    - When GS2 could not read the referral state (`unread`), the exchange succeeds and gives nothing. Read `settled`
      after the exchange and send it again while it is 0, or exchange it again at the next start while the player is
      referred and not settled.
    - A player past the milestone can exchange it any number of times, and each exchange is one run of a GS2-Script.
      To cap the runs, put a count up of a counter of the game's own, with a maximum, into its consume actions.
    - It changes what a referral is: a player who passed the milestone long ago can be referred at any time and
      settles at once, so players who already play can pay each other rewards by trading codes. Size the rewards to
      that.

  Each run of the transform is one run of a GS2-Script, billed as such, referred player or not.
- The transform also gives nothing when GS2 could not read the referral state at that moment; it has counted nothing
  then, and the next milestone that runs it tries again. The result of the action in the transaction names what it did:
  - `paid`: both sides counted and sent their message;
  - `referrerNotCounted`: the player was counted and sent their message; the referrer was at the limit (or GS2 failed
    to count the referrer) and got nothing;
  - `notReferred`, `settled`, `mutual`, `referredTwice`, `misconfigured`, `unread`, `noPlayer`: nothing was counted or
    sent;
  - `refereeNotCounted`: GS2 refused to count the player, who settled since the script read them (or GS2 failed);
    nothing was counted or sent;
  - `notSent`: the counts were made, but a message failed to send; it is not sent again.
- The code entry looks the referrer up in the GS2-Account namespace `Account` of `foundation-core-identity`. Keep its
  `differentUserIdForLoginAndDataRetention` off: with it on, the user ID a player has in the game is not the account's
  user ID, and every code is refused.
- The names `Referral` (GS2-Exchange, GS2-Experience, GS2-Friend, GS2-Limit and GS2-Lock), `ReferralReward` (GS2-Exchange) and
  `ReferralScript` (GS2-Script) are the package's: give no namespace of your own those names in those services.

## In the game

- A player's referral code is their user ID (the session's `UserId`), a lowercase UUID. Showing it shorter is the
  game's work: for example, the 16 bytes of the UUID in base58 make 22 characters. Turn the entered code back into the
  lowercase UUID before sending it; the check refuses anything else, capitals included.
- Send the code with the generated `Enter` of the `Referral` row, whose `config` is one entry with the key `referrer`
  and the user ID as its value: from a binder of
  `DefaultReferralBinderFactory.Instance.CreateAsync(new ReferralId("referral"), gs2, session)`, call
  `Enter(new[] { new EzConfig { Key = "referrer", Value = userId } })`. A refused code fails with
  `exchange.exchange.exchangeTriggerScript.error.deny`, which does not tell which check refused it; the game can check
  the form and the player's own code before sending. When GS2 could not read the referral state, it fails with a server
  error that is worth sending again. An entry within 10 seconds of an entry that passed the checks is refused too, also
  when that exchange failed afterwards: after a failed entry, wait 10 seconds before sending the code again.
- The messages arrive in the inbox of `foundation-liveops-inbox`; the player reads them as any other message.
- Show whether the player was referred with a `ReferredByListHandler`: it has one row, whose id is the referrer's user
  ID, once a code was entered, and none before. A row whose `recorded` is 0 is not a referral: leave it out.
- Show how many of the player's referrals settled with a `ReferralFriendListHandler`: one row per player the player has a
  settled referral with, whose id is that player's user ID. **The player's own referrer is a row too once the player
  settled**, so leave out the row whose id is the `ReferredBy` row's: the rest are the players this player referred.
  The list follows a settlement that happens while the game runs, although the referred player causes it: GS2 notifies
  the referrer and the SDK reads the list again. Do not call `Invalidate()` or `Reload()` for it.
- The rows are the settlements made with 0.0.5 or later that the referrer was paid for. When the game ran an earlier
  version, read the count from the counter below instead, which holds them all.
- The referred player gets no such notice of their own settlement: their list shows it from the next time it is read,
  such as the next start. Their reward message arrives at once.
- A referral message has no kind: its text is the `metadata` the inbox shows (see the usage notes of
  `foundation-liveops-inbox`), and the package tags it with nothing. A game that shows how many of the player's
  referrals settled does not tell them from the message text: it uses the rows above.
- The number that decides the limit is the GS2-Limit counter `referrals` of `referral` in the namespace `Referral` (and
  `settled` is the referred player's). No type of the package holds it. A game that shows it reads it again whenever a
  message arrives, and when the player opens the inbox, whatever the messages say. A message arrives while the game runs when the inbox's
  namespace notifies the player (its `ReceiveNotification`, which `foundation-liveops-inbox` sets from 0.0.4). In
  Unity, `ItemAdded` of the generated `MessageListHandler` (or GS2-Inbox's `OnReceiveNotification`) fires for such a
  message. `ItemAdded` also fires once for each message already in the inbox when the list first loads: gather those
  into one read.
- Before each read, `Invalidate()` that one counter, then read it with `ModelAsync()`: in Unity,
  `gs2.Limit.Namespace("Referral").Me(session).Counter("referral", "referrals")`. The count changes inside another
  player's transaction, which the SDK's cache does not know of, so while the counter is in the cache, `ModelAsync()`
  alone returns the old count. After the `Invalidate()` it reads GS2, and the reads after it get the new count from
  the cache. Do not call `ClearCache()` for it: that drops the whole cache. GS2 answers a counter not counted yet with
  a count of 0; read a `NotFoundException` as 0 too. The count never goes down (the limit model does not reset, and
  nothing in the package counts it down), so when reads overlap, keep the larger value.
- The generated `Referral` binder does not read `maxReferrals` back: its `MaxReferrals` is always 0. A game that shows
  the limit takes it from its own DSL, or reads the `maxValue` of the `Gs2Limit:CountUpByUserId` consume action of the
  rate model `referrer` in the GS2-Exchange namespace `ReferralReward`, as the live demo does.

## What a client cannot do

- Settle without the milestone: GS2-Script has no API a client may call, so only a transaction GS2 issues from master
  data runs `SettleReferral`: the milestone's, or a settling exchange whose verify actions GS2 checks first, as long as
  they read a state no client can write (see the settling exchange above).
- Take the rewards: they are rate models of the GS2-Exchange namespace `ReferralReward`, where GS2 refuses a client's
  exchange (`enableDirectExchange` is off); only the settlement reads them.
- Record a referrer without the check: no client can raise a GS2-Experience experience. A client can make any number
  of its own statuses of experience 0, so the checks list a player's records, every page, and never read a status by
  its key, which would make one among another player's records. Only a player's own client can make their list long: a
  player with more than 10,000 statuses in `referredBy` cannot enter a code or settle, and their code cannot be entered
  (a server error each).
- A client can count up its own GS2-Limit counters, as GS2 lets any client do, but only to its own loss: a referred
  player who counts up `settled` gives up the reward, and a referrer who counts up `referrals` gives up their own
  rewards and the entries of their code. Players the referrer referred are paid all the same.
- Change the settled referrals on screen: the GS2-Friend namespace `Referral` refuses every friend request and every
  removal a client sends, so only a settlement adds a pair. It is apart from the namespace `Friend` of
  `foundation-social-graph`: a referral makes no friend there.
- A client can release its own GS2-Lock mutex and enter two codes at once. A player recorded with more than one
  referrer never settles. Two players who enter each other's code at the same moment both get in, and neither settles.
