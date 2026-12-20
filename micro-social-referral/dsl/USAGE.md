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
   exception is two settlements counting the same counter at once (two milestones of the player at the same moment, or
   two referred players of a referrer one below the limit): GS2 refuses the transaction of the later one, milestone and
   all, and when it is sent again the settlement finds the player settled or the referrer at the limit.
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
  - `maxReferrals`: how many referrals of one player can settle, 1 or more;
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
  end of the tutorial), offer the code entry only before it, or also put the transform into a milestone that repeats
  (a quest clear): once a player is settled, it gives nothing. Each run is one run of a GS2-Script, billed as such,
  for every player who reaches the milestone, referred or not.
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
- The names `Referral` (GS2-Exchange, GS2-Experience, GS2-Limit and GS2-Lock), `ReferralReward` (GS2-Exchange) and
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
- To show whether the player was referred, or how many of their referrals settled, read GS2 from code: the GS2-Experience
  statuses of `referredBy` in the namespace `Referral` (one per referrer, its `propertyId` the referrer's user ID), and
  the GS2-Limit counters of `referral` in the namespace `Referral` (`settled` of the referred player, `referrals` of the
  referrer). The package has no row for them.

## What a client cannot do

- Settle without the milestone: GS2-Script has no API a client may call, so only a transaction GS2 issues from master
  data runs `SettleReferral`.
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
- A client can release its own GS2-Lock mutex and enter two codes at once. A player recorded with more than one
  referrer never settles. Two players who enter each other's code at the same moment both get in, and neither settles.
