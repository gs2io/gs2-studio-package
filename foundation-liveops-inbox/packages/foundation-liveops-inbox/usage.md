# foundation-liveops-inbox

The player's inbox, kept by GS2-Inbox in the namespace `Inbox`. A `Message` row is one message in the signed-in
player's inbox; a `GlobalMessage` row is a message for every player, which reaches an inbox only when the game asks
for it (see "Not in this package").

## In the DSL

- Send a message to the player with the transform `SendMessage` (`metadata`, the text the game shows, and
  `expireDays`, how many days the message stays), or with `SendMessageWithReward`, which also attaches `rewards`,
  acquire actions GS2 runs when the player reads the message. Call them from an action of your own, such as a GS2
  exchange's `acquireActions` or a quest's rewards; each one sends to the player who ran that action.
- A `GlobalMessage` row is one message for every player: `payload` is the text, and `begin` and `end` the period in
  which a player can receive it (the package keeps that period in the GS2-Schedule namespace `InboxSchedule`, one
  event per row). A global message carries no reward: the type has no property for one, so a reward for every
  player cannot be sent this way. To give every player a reward, send each a `SendMessageWithReward` from an action
  every player runs, as the `Deliver` button of the live demo's `Gift` rows does.

## In the game

- Show the inbox with a `MessageListHandler`, or one message with a `MessageHandler` (a script passes the message's
  name with `SetSdkKeys(...)`). `MessagePayloadLabel` shows the text and `MessageReadActiveToggle` is true once the
  message is read (`isRead`).
- The list's order is not the order the messages arrived in: the generated list orders its rows by message name, which
  GS2 makes up. To show the newest first, set the `MessageListHandler`'s `Comparer` from a script to one that
  compares the rows' `ReceivedAt`.
- No Handler holds the inbox as a whole: a `MessageHandler` holds one message, and a `MessageListHandler` cannot stand
  in for a Handler above an item. The inbox panel's heading and other fixed text are therefore the game's own, or
  `templateLabel`s on `GlobalMessage` when the game places a `GlobalMessageHandler` (one `GlobalMessage` row, by its
  `_id`) above the panel. Write such text per locale (`{ ja: "...", en: "..." }`) with no placeholders: it then
  shows without waiting for the row. Text of one message goes on `Message`.
- Reading a message calls the generated method `Read` on its row: GS2 marks it read and runs its rewards. The package
  has no button for it; add a `UiItem.buttonAction` on `Message` in your own package, as the live demo's
  `OpenButton` does, or call it from code. Do not call `Invalidate()` or `Reload()` after it: the handlers follow the
  result.
- A message sent to the player while the game runs (one GS2 puts in that player's inbox, such as a message the
  operator sends to the player) appears by itself. The package has GS2 notify the `default` GS2-Gateway, which GS2
  makes with the project, the generated sign-in listens on it, and the SDK clears its copy of the list when the
  notice arrives. Do not call `Invalidate()` or `Reload()` for it, and do not delete that gateway.

## Notices on the phone

While a player is not connected, GS2 can send the notice of a message to their phone, through the project's Firebase
settings on GS2-Gateway. The package ships it off. Turn it on with `overrideNamespace` (GS2 Studio 2026.12.36 or
later), and give the text your players read in each language:

```ts
masterDataOverrides: [
  overrideNamespace(inbox.namespace("inbox"), {
    receiveNotification: {
      enableTransferMobileNotification: Bind.static(true),
      sound: Bind.static("default"),
      mobileNotificationMessages: Bind.static([
        { locale: "default", title: "My Game", message: "A gift has arrived." },
        { locale: "ja", title: "マイゲーム", message: "プレゼントが届きました。" },
      ]),
    },
  }),
],
```

- GS2 picks the entry whose `locale` is the one the player's device token was registered with, then `default`, then the
  first.
- The list replaces the package's own, a plain "You have a new message in your inbox." in English and Japanese. Never
  override it with an empty list: the phone then shows the notice's raw JSON, with the player's and the message's ids.
- The text is one for every message: it cannot hold the message's own `payload`.
- The game registers the player's Firebase device token with GS2-Gateway itself; no package does.

## Not in this package

- Receiving the global messages. GS2 copies a global message into a player's inbox only when the player calls
  ReceiveGlobalMessage, and GS2-Bind has no generated call for it, so no delegated action or button can. Call it
  from the game's code, such as after sign-in:
  `await gs2.Inbox.Namespace("Inbox").Me(session).ReceiveGlobalMessageAsync()`, where `gs2` is
  `Gs2.Unity.Util.Gs2ClientHolder.Instance.Gs2`. GS2 copies each global message whose period includes now and that
  the player has not received yet; the copies are then `Message` rows. The call itself makes the handlers read the
  inbox again, as an action does, so the new messages appear without `Reload()` or `Invalidate()`.
  GS2 also sends the notice of each copied message (see "In the game"), so the copies appear even when the response
  is lost. When the notice does not arrive either, the list keeps what it showed until the call is sent again and
  returns. Sending it again copies nothing twice.
- Reading every message at once (GS2's BatchRead): GS2-Bind has no generated call for it either.
