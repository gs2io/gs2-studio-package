<!-- Written by GS2 Studio's Unity code generation, which rewrites it on every run. Do not edit. -->
# Building Unity scenes from GS2 Studio's generated code

GS2 Studio writes the game's GS2 code into `Assets/GS2Studio/Generated/` and rewrites this file with it. Never edit
either: change the GS2 Studio project and run `codegen unity` again. Keep the game's own scripts, scenes and prefabs
outside `Assets/GS2Studio/Generated/`, which every run replaces. The DSL documents cited below are in the `docs/`
folder of the package DSL directory (`dsl init` writes it).

## What is generated

- `Handlers/<Type>Handler.cs`, `<Type>ListHandler.cs`, `<Type>ListBy<Property>Handler.cs`: hold the rows of a type.
- `Handlers/UI/<Type><Item>.cs`: one component per UI item of the DSL (label, template label, value, countdown, image,
  gauge, button action, active toggle, interactable).
- `Handlers/<Type>.showroom.json`: the handler classes of a type, their Inspector fields, the values this project
  gives its key fields (`keyValues`), and each UI component class with its kind and the fields to fill. Read it
  instead of guessing field names.
- `Runtime/Gs2StudioAccount.cs`: the GS2-Account namespace the project deploys (see "Sign-in").
- `Runtime/Gs2StudioActionFailures.cs`: the static event every button action also sends its failures to
  (see "When an action fails").
- `Runtime/Gs2StudioNamespaces.json`: the GS2 namespaces the project deploys, which "This project" lists.
- `Runtime/Gs2StudioNamespaces.cs`: the same namespaces as constants by service (such as
  `Gs2StudioNamespaces.Gs2Exchange.<Name>`), and `MasterDataTargets`, those whose master data a script can read in one
  request (see "Scripts that call the GS2 SDK"). It is absent when deploy cannot tell what a package creates.
- `<Type>OverlayEntry.cs`, `<Type>OverlayLoader.cs` and `Resources/Overlays/<Type>/`: one asset per row of a type
  with `assetDelivery` properties, in the type's namespace with its handlers ("This project" names it). Read a row's
  entry with `<Type>OverlayLoader.Active.Get(rowId)`, passing the row id
  GS2 receives (the entry's `RawInstanceId`: the id the GS2 Studio project gives the row, composed from its key values
  for a composite-key type), not the asset's file name: the loader maps the id to the file name itself.
- To deliver those assets apart from the build (Addressables, the game's own download), load the assets of every type
  first, then pass them all to `OverlayLoaders.Preload(...)` (in `Generated/OverlayLoaders/OverlayLoaders.cs`, in the
  namespace that file declares). It changes nothing yet: it sorts the assets into a loader for every type and reports
  the assets no type took (`Unclaimed`), the types that got none (`EmptyTypes`) and the assets it left out
  (`Skipped`: an empty or repeated row id). Check that `Unclaimed` and `Skipped` are empty, read a type's entries
  with the returned preload's `Loader<<Type>OverlayEntry>()` (`Get` and `GetAll`) to check references between types,
  then call `Apply()`, which replaces the loader of every type at once, a type that got no asset included. Apply can
  come frames later, while the game keeps the assets loaded, but before any handler or Binder of those types reads a
  row: a row read earlier keeps the values of the loader active then. A preload never applied changes nothing, and
  applying it again installs the same loaders. `UsePreloaded(...)` preloads and applies at once. A type added to or
  removed from the DSL needs no change to the calls of Preload and Apply.

## Scene

One GameObject at the scene root (such as `GS2`) holds:

1. `Gs2ClientHolder` (Add Component > GS2/Core). Add `Assets/GS2Studio/Gs2Environment.asset`, which
   `deploy unity-environment` writes, to Environments, and set Active Environment Name to the asset's `name`,
   not its file name. "This project" gives that name, so the asset, which holds the client secret, need not be
   opened. Wire its `onError` (an internal field: in the Inspector, or as a serialized property) to its own
   `DebugErrorHandler(Gs2Exception, Func<IEnumerator>)`, which logs GS2 errors; without a listener they are not logged.
   It is the only place a failure to start the client (a wrong environment name or client credentials) is reported:
   `Gs2AutoLoginAction` waits for the client and says nothing. That failure comes with a null retry and is a setting
   to fix, not one to try again: show it and stop.
2. `Gs2GameSessionHolder` (GS2/Core).
3. `Gs2AutoLoginAction` (GS2/Account/AutoLogin), which signs in (see "Sign-in"). For testing, wire its `onError`,
   and any other GS2 component's, to `Gs2ClientHolder.DebugErrorHandler`, which only logs: it never runs the
   retry it is given, so sign-in stops at an error. A game's own listener shows the error and, when the retry it is
   given is not null, can run it with `StartCoroutine(retry())` (see "Sign-in").
4. `Gs2HolderRuntimeContextProvider` (GS2 Studio/Runtime), through which the handlers reach the holders.

Then:

- Put each `<Type>Handler` on an ancestor of every component that reads it, typically the page root. A component
  uses the nearest `<Type>HandlerBase` above it, and without one it logs a warning and does nothing. A condition
  on another type's row reads every `<Type>Handler` above it. A single-entry type's handler takes no row id; what
  the others take is under "This project". REFERENCE.md "Rows in the game" and "Another type's row".
- To show two rows of one type on a page, give each row its own `<Type>Handler`: put the second one on a child
  GameObject and the components that show its row below that child, since a component reads the nearest handler.
  A page may hold several handlers of one type, even for the same row.
- A handler starts loading by itself in its `Start`, so one whose GameObject has never been active loads nothing
  until a script calls it (`SetKeys` or `Reload`, for example); one hidden after it started keeps following its
  rows. Put handlers on GameObjects that stay active, and hide only what shows the rows, such as a child of the
  handler, with `SetActive` or a `CanvasGroup`.
- A list is a `<Type>ListHandler` with `_itemPrefab` (a prefab with a `<Type>ListItemHandler` at its root
  and the row's components below it) and `_contentParent`; set `_axis` when the type has one. Assign the prefab
  asset (`AssetDatabase.LoadAssetAtPath`), not an object in the scene, and read the field back after saving the scene.
  A list whose rows only a script reads needs no item UI: leave both `_itemPrefab` and `_contentParent` empty,
  and the handler holds the rows without creating items.
- A list handler hands over its rows already sorted, in the order of the type's sort setting (ascending id without
  one), and keeps its items as children of `_contentParent` in that order as rows come and go (call its
  `Resort()` after a row's sort property changes). Lay them out with a layout group on `_contentParent` and do
  not sort them in a script. For another order, change the type's `sort` in the DSL, or set the handler's
  `Comparer` from a script. REFERENCE.md "Rows in the game" and "Keys and identity".
- The scene needs an `EventSystem` whose input module matches Player Settings > Active Input Handling
  (`InputSystemUIInputModule` for the Input System package).
- A `Canvas` added as a component starts in World Space: set Screen Space - Overlay (or Camera), and add a
  `CanvasScaler` and a `GraphicRaycaster`, without which no Button gets clicks. After reparenting UI objects
  under a Canvas, make sure their localScale is 1.

## Screen states

What a screen shows and allows follows the player's data through the generated condition components. Place them and
fill their lists; do not write scripts that switch panels or buttons, except by the clock: no condition component reads
the time, so a script of the game opens a button only during a row's period (GS2 refuses the action outside it anyway).

- An interactable (`UiItem.interactable`) makes the Selectables, such as Buttons, in `_interactableWhenTrue`
  interactable while its condition holds, and those in `_interactableWhenFalse` while it does not. Use it to allow
  an action's button only when the action can succeed.
- An active toggle (`UiItem.activeToggle`) activates the GameObjects in `_activeWhenTrue` while its condition
  holds, and those in `_activeWhenFalse` while it does not. Use it to show what belongs to one state, such as a
  panel or a different button. Put it on a GameObject that stays active, never on one it hides. REFERENCE.md
  "UI components".
- Until its own row has loaded, a condition component leaves its targets as the scene has them, so save the scene in
  the state to show before data arrives (for example a Button not interactable). While a row of another type that its
  condition reads cannot be read (not loaded, or no handler above holds it), an interactable makes both lists not
  interactable, and an active toggle leaves its targets as they are.
- "This project" lists each type's button actions and condition components, and its other components (labels, values,
  gauges and the like) that read a row of another type, with the rows of other types each one reads: put a
  `<Type>Handler` holding each of those rows above the component, as well as the handler of the component's own type.

## Wiring

- No component writes to a `Text` by itself. Wire the `OnUpdate` (`UnityEvent<string>`) of each label,
  template label and countdown to the text element's `text`: in the Inspector, with
  `UnityEditor.Events.UnityEventTools.AddPersistentListener` in an editor script, or by setting the event's
  serialized `m_PersistentCalls.m_Calls` with a scene-editing tool.
- In an editor script, a component's public `OnUpdate` is its serialized event, and a property setter becomes a
  listener through `Delegate.CreateDelegate`. Mark the component dirty and save the scene; the call is Runtime Only:

  ```csharp
  var setText = (UnityAction<string>)System.Delegate.CreateDelegate(
      typeof(UnityAction<string>), text, typeof(Text).GetProperty("text").GetSetMethod());
  UnityEditor.Events.UnityEventTools.AddPersistentListener(label.OnUpdate, setText);
  UnityEditor.EditorUtility.SetDirty(label);
  ```

  For TextMeshPro, use `typeof(TMP_Text)` and the `TMP_Text` component.
- Generated components serialize their events as `_onUpdate` (label, template label, value, countdown),
  `_onSelect` (value), `_onRemaining` and `_onCounting` (countdown), and `_onCompleted`, `_onFailed`
  and, on a button action that keeps an action whose result is unknown, `_onPendingChanged` (button action).
  One persistent call:

  ```yaml
  _onUpdate:
    m_PersistentCalls:
      m_Calls:
      - m_Target: {fileID: <the Text component>}
        m_TargetAssemblyTypeName: UnityEngine.UI.Text, UnityEngine.UI
        m_MethodName: set_text
        m_Mode: 0
        m_Arguments:
          m_ObjectArgument: {fileID: 0}
          m_ObjectArgumentAssemblyTypeName:
          m_IntArgument: 0
          m_FloatArgument: 0
          m_StringArgument:
          m_BoolArgument: 0
        m_CallState: 2
  ```

  `m_Mode` 0 passes the event's own arguments, 1 passes none, and 5 passes `m_Arguments.m_StringArgument`.
  `m_CallState` 2 runs the call in Play mode and in builds (Runtime Only).
- Assembly-qualified names (`Namespace.Type, Assembly`) of the types this guide wires:
  - `Gs2.Unity.Util.Gs2ClientHolder, Gs2.Unity`: method `DebugErrorHandler`; event field `onError`.
  - `Gs2.Unity.Util.Gs2GameSessionHolder, Gs2.Unity`.
  - `Gs2.Unity.Util.ErrorEvent, Gs2.Unity`: the type of every `onError` and of a button action's `_onFailed`; a
    listener takes `(Gs2Exception, Func<IEnumerator>)`.
  - `Gs2Bind.Gs2Account.Gs2AutoLoginAction, Gs2Bind.Unity`: event fields `onAccountCreated`,
    `onRestoreAccount`, `onAutoLoginComplete` and `onError`. From io.gs2.bind 2026.12.3, the properties
    `OnAccountCreatedEvent`, `OnRestoreAccountEvent`, `OnAutoLoginCompleteEvent` and `OnErrorEvent` return them for
    `AddPersistentListener`.
  - `Gs2Bind.Gs2Account.Gs2PlayerPrefsAccountStore, Gs2Bind.Unity`: methods `Remember`, `Restore` and
    `Forget`.
  - `UnityEngine.UI.Text, UnityEngine.UI`: method `set_text`.
  - `TMPro.TMP_Text, Unity.TextMeshPro` (the base of TextMeshPro's text components): method `set_text`.
  - Generated classes and the game's own scripts: assembly `Assembly-CSharp` (`Assembly-CSharp-Editor` for
    those in an `Editor` folder), unless an assembly definition covers their folder. The generated namespaces are
    under "This project".
- Not wired for you: `_button` of a button action (empty, it does nothing and logs nothing), `_target` of a gauge
  and of an image, and the lists of an active toggle and an interactable. `_handler` fields find their handler.
- An image component loads nothing: implement `partial void ApplyImage(Image target, string reference)` in your
  own part of its class.
- A gauge sets `fillAmount` of its target `Image`, which shows only when the Image Type is Filled and the Image
  has a Source Image; otherwise the gauge warns once in the Console. Use a sprite that is white to its edges with no
  border, such as a small white texture imported as Sprite (2D and UI). A fill stretches the border and soft edges of
  a sprite made for Sliced, such as the built-in `UISprite`, and blurs.
- A button action logs its own failures, so its `OnFailed` (the `onError` signature) is for the game's error UI (see
  "When an action fails"). A button inside a prefab, such as a list item, cannot point `OnFailed` at the scene: the
  scene's error UI receives its failures through `Gs2StudioActionFailures.Failed`.
- A `ref` property holds the id of a row of another type, so a label bound to it shows that id. To show that row's
  own items instead, such as the display name of the row a player's record points at, put that type's `<Type>Handler` with its
  generated components where they show, and pass the row's keys to its `SetKeys` from a short script: on enable,
  read the referring handler's `Model` when `HasValue` is true (it can load first), subscribe to its `Updated`
  (it passes the row's model), and call `SetKeys` when the referenced keys change (and pass the other keys
  "This project" lists for that handler). It only passes keys; showing and hiding stay with the generated toggles.
  Leave that handler's text key fields empty in the Inspector: it loads nothing until `SetKeys` gives them, so it
  never shows another row's items first. A number or bool key is never empty: the handler loads the row with that
  value until `SetKeys` changes it.
- When a row has already loaded, the generated code calls back at once, in the same frame: a generated component
  sends `OnUpdate` from inside its own `OnEnable`, and a handler raises `Bound` and `Updated` as soon as it gets
  the row (a list item handler while the list creates the item from its prefab). This can come before the game's own
  scripts, even on the children, have run `Awake` or `Start`, so a listener must not rely on them being set up:
  do such work in `Start` or later, or wait one frame.
- Show the time left until a timestamp of a row with the generated countdown (`UiItem.countdown`), not a
  hand-written timer: it counts on the GS2 session's clock. While the timestamp holds no time, it sends the item's
  `fallbackText`, or empty text when the DSL sets none.
- A timestamp label shows UTC (`yyyy-MM-dd HH:mm`, no zone); for local time, format the handler's `Model` value in a script.
- Do not call `Reload` or `Invalidate` after an action, nor after one that failed: handlers follow action results
  through the GS2 SDK cache, and an `Invalidate` tells a list that its row is gone. A row GS2 changes at a time
  without an action, such as an event's end or the daily reset, is read again by a countdown to that time whose DSL
  item sets `invalidateAtZero` (its class summary says so): it invalidates its `<Type>Handler` for each such time,
  also when shown again after it, and asks again a little later while GS2 still holds the time. Without it, call the
  handler's `Invalidate()` when such a countdown sends `OnRemaining` zero, only once for each time: it sends zero
  again each time the row updates while the time is still past, and at once when shown again after it.
  A countdown stops while its GameObject is inactive: to catch the change while a panel is hidden, put it on a
  GameObject that stays active. A handler that predicts such a change itself needs no call: a package's usage notes
  (`surfaces/<packageId>.md` in the DSL folder) say when one does. REFERENCE.md "Rows in the game" and
  "When an action fails".

## When an action fails

A button action's `OnFailed` receives a `Gs2Exception` and a retry. After `OnFailed`, every button action also
sends the button, the same exception and the same retry to the static event `Gs2StudioActionFailures.Failed` (in
`Generated/Runtime/Gs2StudioActionFailures.cs`, in the namespace that file declares, `GS2Studio.Generated.Runtime` by
default). Receive the failures of buttons inside prefabs there, from a script in the scene that shows the error UI:
subscribe in its `OnEnable` and unsubscribe in its `OnDisable`. Handle a failure in one of the two places, not both,
or the player sees it twice. Tell failures apart by the exception's `RecommendRetry`, not by its message:

- `RecommendRetry` true (no connection, a time-out, a server error, `ConflictException`, `QuotaLimitExceededException`):
  the result is not known. Show that the operation did not finish and let the player try again: run the retry when it
  is not null (`StartCoroutine(retry())`), or let the player press the button again. A button action whose method
  writes through GS2 (it grants or spends, sends or accepts a friend request, runs a guild operation, saves a form, and
  so on) keeps the action and passes a retry that sends it again with the same duplication key, so GS2 carries it out
  once and answers the retry with the first result; pressing the button again does the same. Its `HasPendingRetry` and
  `OnPendingChanged` (`UnityEvent<bool>`) say while it keeps one, for example to label the button "Retry". It forgets
  the action when its handler moves to another row (told by every key naming it: another owned character of the same
  kind is another row), and keeps it when the same row is opened again (even through
  `SetKeys`) or the button is hidden. It keeps the action only in memory: leaving the scene forgets it. Other button
  actions pass a null retry.
- `RecommendRetry` false (`BadRequestException`, `NotFoundException`, `UnauthorizedException`, `UserCancelException`):
  GS2 refused. One way to recover: return to where the game signs in (its title screen, for example), call
  `Gs2ClientHolder.Instance.Gs2.ClearCache()` and `Gs2GameSessionHolder.Instance.Logout()`, and sign in again
  through `Gs2AutoLoginAction`. Signing in again in the same scene needs io.gs2.bind 2026.12.3 or later: with an
  earlier one, `Gs2GameSessionHolder` stops its dispatch loop at `Logout()`, so load the sign-in scene again.
- `UpgradeRequiredException` (status 426) and `MaintenanceException`, a kind of it, have `RecommendRetry` false too, but
  signing in again fails the same way while the build is outdated or GS2 is under maintenance. Tell them apart by type
  before splitting by `RecommendRetry`: `MaintenanceException` first, to show the maintenance notice, then
  `UpgradeRequiredException`, by its error code (send the player to the update, or run the version check again when the
  proof is missing). Retry neither automatically. In a project with `foundation-liveops-version`,
  `surfaces/foundation-liveops-version.md` names the codes. The types
  need io.gs2.csharp.sdk 2026.12.22 (`UpgradeRequiredException`) and 2026.12.24 (`MaintenanceException`) or later in
  `Packages/manifest.json`: an earlier one passes a 426 as an `UnknownException`, whose `RecommendRetry` is true.
- A failure of sign-in itself is not sent back to sign-in, which would sign in again and fail the same way: see
  "Sign-in".
- Do not call `Invalidate()` or `Reload()` in either case. Allow a button only while its action can succeed (see
  "Screen states"), so that the refusals the game expects do not happen. Show one no condition can prevent (starting
  outside a period) by its error code, which a package's notes name, without returning to sign-in. Buttons log GS2's
  answers as warnings (`<Button>: <Method> failed: ...`) and only other exceptions, which are faults, as errors.

A script that calls a Binder method or the SDK itself gets the same exceptions and handles them the same way. These are
the script's own to get right:

- `RecommendAutoRetry` is true for a failure that usually passes when sent again a moment later (a time-out, a server
  error, `ConflictException`, `QuotaLimitExceededException`). Send such a failure again after a short wait, a few times
  (twice, for example), and only then ask the player as for `RecommendRetry` true. When `RecommendRetry` is true and
  `RecommendAutoRetry` false (such as no connection), ask the player at once. A Binder method does not send a failure
  again by itself, and neither does a generated button: it passes the failure to `OnFailed` at once.
- A generated Binder method that takes `duplicationAvoider` (most of those that write through GS2) sends it as the
  duplication key. Make one key for each operation the player starts (`System.Guid.NewGuid().ToString()`), keep it, and
  pass it to every attempt of that operation: GS2 carries the operation out once, and for an hour after it succeeded
  answers an attempt with the same key and the same arguments with the first result. A purchase through the platform
  store and its `...WithReceipt` method take no key: the store transaction id keys them.
- An operation of several actions keeps a key for each and, when tried again, skips the actions that already passed
  instead of starting over. Started over, a check placed before an action that already passed can refuse, because that
  action has already changed what the check reads (a balance it spent, for example).
- For 3 minutes after the SDK first applies a transaction's results to its cache, it does not apply them again when
  another attempt with the same key returns them. What a script reads from the cache after an action, such as what
  the transaction granted, therefore comes from the first attempt that was answered: clear it before the first attempt
  of an operation, not before its retries. A retry sent more than 3 minutes after the results were first applied
  applies them again: clear it before such a retry.

## Sign-in

- Set `Gs2AutoLoginAction.accountNamespace` to `Gs2StudioAccount.NamespaceName` from
  `Generated/Runtime/Gs2StudioAccount.cs`, in the namespace that file declares (`GS2Studio.Generated.Runtime` by
  default); an editor script can assign the constant. That file is absent when
  the project deploys no GS2-Account namespace or more than one; then add one to the project, or ask the user which.
- Without `persistAccount`, every Play signs in as a new player. To continue as the same player, set
  `persistAccount`, add `Gs2PlayerPrefsAccountStore` (GS2/Account/PlayerPrefs Account Store), and wire
  `Gs2AutoLoginAction`'s `onAccountCreated` to its `Remember` and `onRestoreAccount` to its `Restore`
  (`m_Mode` 0). PlayerPrefs keeps the password in plain text, as a save file would.
- Split `Gs2AutoLoginAction`'s `onError` by the exception's `RecommendRetry`. When it is true, show that sign-in did
  not finish and run the retry it is given (`StartCoroutine(retry())`), at once or when the player asks. When it is
  false, do not retry or sign in again: handle a `NotFoundException` as below, and show any other error and
  stop.
- When the saved account no longer exists on the server (its stack was deleted and deployed again, or the account
  was saved by another Unity project with the same company and product name, which share PlayerPrefs, while it
  signed in to another GS2 project), sign-in raises a `NotFoundException` through `onError` and stops:
  nothing retries unless the `onError` listener runs the retry it is given, and a retry restores the same saved
  account. Call the store's `Forget()` first, then retry
  or Play again, and a new account is created. A `NotFoundException` also comes when the project's GS2-Account
  namespace is not deployed, and then `Forget()` does not help: ask the user to deploy the project.
- Before the first Play after the game moves to another GS2 project (new credentials in `Gs2Environment.asset`),
  call the store's `Forget()` once, or give the `Gs2PlayerPrefsAccountStore` another `keyPrefix`: the saved
  account belongs to the project it was created in.
- A player's data, such as balances and progress, is kept on GS2 under the player's user ID. The device keeps only
  the saved account (its user ID and password in PlayerPrefs), so signing in with it again brings the data back.
  `Forget()` removes only the saved account: the data stays on GS2, but that player can no longer sign in from the
  device.
- To keep several accounts on one device (save slots, or a second player while testing), use a `Gs2PlayerPrefsAccountStore` with
  another `keyPrefix` (`gs2.account` by default): the saved account of the first stays.
- To switch the player on a device (take over another account, start over as a new player), go back to the sign-in
  scene as after a refusal, and first stop everything the game runs for the current player: dispose the Binders and
  Binder collections its scripts created, and stop or finish work that still sends for that player, such as a save in
  progress or a retry it keeps. Then call `ClearCache()`, `Logout()` and, to drop the saved account, the store's
  `Forget()`, and sign in again. Before signing in again with the same `Gs2AutoLoginAction`, set its `userId`
  and `password` to null (or to the account taken over): it keeps them in memory and signs in with them again, and
  `Forget()` removes only what the store saved. Anything left running keeps the old session and can write the old player's data after
  the switch: `Logout()` does not stop it, and neither does it move the handlers of a scene that stays loaded to the new
  session, so load the scenes that hold handlers again after signing in. When the project's version gate checks every
  call (`foundation-liveops-version`), run the version check again for the new player: its proof names the player.
- A sign-in that fails with `AccountAuthenticationRefusedException` was refused for a banned account or for one waiting
  to be deleted. `surfaces/foundation-core-identity.md` says how to tell them apart and how to let the player cancel the
  deletion or start over. Do not retry it.
- In a project with `foundation-liveops-version`, a maintenance that stops every call also stops sign-in, which fails
  with `MaintenanceException`, unless the `VersionGate` row's `enforcementExemptSecurityPolicyId` allows the calls a
  client makes before the version check (`surfaces/foundation-liveops-version.md`). With it set, the player signs in
  and the version check's result lists the maintenance for the game to show.
- Once `Gs2GameSessionHolder.Instance.Initialized` is true, `Gs2GameSessionHolder.Instance.GameSession.UserId` is the
  signed-in player's user ID.
- The client ID and secret: LLM.md "8. The game's GS2 client credentials".

## Language

- Generated labels show localized text in `Gs2Locale.Current` (`Gs2Bind.Localization`) and update on
  `Gs2Locale.Changed`. Switch with `Gs2Locale.Set` and a locale, such as `Gs2Locale.Set("en")`; with
  `com.unity.localization` installed, it follows that package's selected locale. REFERENCE.md "Localized text".
- `Gs2Locale.Current` starts from the device language and can be a regional tag such as `en-US`: compare its
  language prefix, not the whole tag.
- A Button's `onClick` cannot call the static `Gs2Locale.Set`. Add a component such as
  `public class LocaleSwitch : MonoBehaviour { public void Set(string locale) => Gs2Locale.Set(locale); }` and
  wire `onClick` to its `Set` with the locale as the argument (`m_Mode` 5).
- Fixed text, such as headings and button captions, comes from a `UiItem.templateLabel` whose template is text per
  locale with no placeholders, when the DSL declares one ("This project" lists them): its generated component sends
  the text for `Gs2Locale.Current` without waiting for a row and again on `Gs2Locale.Changed`. Wire its
  `OnUpdate` to the Text as for any label, and put it under its type's handler like every generated component.
  REFERENCE.md "Localized templates". Other fixed text is the game's to localize, or the user can add such a
  template label to the DSL.
- A text element shows only the glyphs its font has. For a locale whose script is not Latin, such as Japanese,
  Chinese or Korean, use TextMeshPro with a font asset made from a font that covers it, or legacy `Text` with a font
  that covers it (its default font falls back to an OS font, which differs by device). When the font has no bold face,
  Bold makes Unity draw a faux bold, which blurs small text in such a script: leave it off.
- GS2 Studio ships no font: the user chooses one and its license, such as Noto Sans JP. To make a TextMeshPro font
  asset from it in an editor script, import the font file (.ttf or .otf), load it as a `Font`, and call
  `TMP_FontAsset.CreateFontAsset(font)`, which makes a dynamic font asset that adds the font's glyphs as text needs
  them. Save it with `AssetDatabase.CreateAsset`, and add its `material` and each of its `atlasTextures` to the
  same asset with `AssetDatabase.AddObjectToAsset`, or they are lost when the project is opened again. Then set it as
  the `font` of each `TMP_Text`, or add it to Fallback Font Assets of the TMP Settings asset so that every text
  falls back to it for the glyphs its own font lacks.
- A TextMeshPro text whose Overflow is Truncate or Ellipsis shows nothing at all when one line of its font, from the
  font's ascender to its descender, is taller than the text's box less its margins: even the first line does not fit.
  Fonts for Japanese, Chinese or Korean, such as Noto Sans JP, have tall lines. Make such a box taller than a line,
  or keep Overflow at Overflow (or Masking).
- Make font assets from static font files of the weights the game shows (a Regular and a Bold file) rather than from a
  variable font file (one with `[wght]` in its name): `TMP_FontAsset.CreateFontAsset` loads a face of the file by its
  index and takes no weight, so a variable font gives only the weight it starts at.

## Scripts that call the GS2 SDK

- `codegen unity` adds UniTask (`com.cysharp.unitask`) to `Packages/manifest.json` when it is missing, so a script
  can `await` the GS2 SDK's `...Async` methods as they are.
- The SDK and GS2-Bind assemblies define `GS2_ENABLE_UNITASK` for themselves when UniTask is installed, so the game
  needs no scripting define. The game's own assemblies do not get that define: do not wrap the game's code in
  `#if GS2_ENABLE_UNITASK`, which leaves it out.
- Call the SDK from the main thread: from a MonoBehaviour's coroutine or `async` method, or after
  `await UniTask.SwitchToMainThread()`. Do not call it inside `Task.Run` or on another thread: in Unity the SDK
  sends its HTTP requests with `UnityWebRequest`, which Unity allows only on the main thread, so such a call fails.
- The name of a GS2 namespace a script passes to the SDK is the one the project deploys, which "This project" lists by
  package. Use the constants of `Generated/Runtime/Gs2StudioNamespaces.cs` instead of writing the name: a namespace
  the DSL no longer has then fails to compile instead of failing at run time.
- Read the player's data and the master data in one call each before the handlers start, so that the handlers and
  Binders find them in the SDK cache instead of sending a request each. A handler starts reading as soon as it can, so
  activate the GameObjects that hold handlers, or load the game's scenes, only after both calls finish. Make the calls
  after sign-in, after the version check when the project's version gate checks every call (before it, GS2 refuses
  the player's data with status 426), and after fixing the master data when the game fixes it. Run both at once:

  ```csharp
  // using System.Linq; using Cysharp.Threading.Tasks; using Gs2.Unity.Util; using GS2Studio.Generated.Runtime;
  var gs2 = Gs2ClientHolder.Instance.Gs2;
  var session = Gs2GameSessionHolder.Instance.GameSession;
  var targets = Gs2StudioNamespaces.MasterDataTargets
      .Select(t => new Gs2.Unity.Gs2Distributor.Model.EzMasterDataTarget { Service = t.Service, NamespaceName = t.NamespaceName })
      .ToArray();
  await UniTask.WhenAll(gs2.LoadUserDataAsync(session), gs2.LoadMasterDataAsync(targets));
  ```

  With UniTask installed (see above), the SDK's `...Async` methods return `UniTask`, so join them with
  `UniTask.WhenAll`, not `Task.WhenAll`. `GS2Studio.Generated.Runtime` is the default runtime namespace; use the one
  `Gs2StudioNamespaces.cs` declares.

  - Both need io.gs2.unity.sdk 2026.12.19 or later (and the io.gs2.csharp.sdk it declares) in
    `Packages/manifest.json`, which `codegen unity` does not raise for them.
  - `MasterDataTargets` holds only the services whose master data GS2 can read this way: GS2 refuses the whole request
    when one target names another service. It takes at most 100 targets: split a longer list into several calls.
  - Master data read this way stays in the cache until it is read again: a deploy that changes master data reaches a
    running game only when it calls `LoadMasterDataAsync` again, such as at the next sign-in. When the game fixes the
    master data at a time (LLM.md "9. Changes after a deploy"), read it after fixing.
  - On a GS2 project whose data store cannot be read this way, `LoadUserDataAsync` fails with a `BadRequestException`
    whose error code starts with `distributor.userDataEntry.dataStoreKeyScheme.` (`...error.unsupported` for the older
    layout). Then leave it out: the handlers read each row when they need it.
- Do not call `ClearCache()` to refresh what a screen shows: it drops every cached row, and each handler and Binder then
  sends its own request again. Handlers and Binders follow the results of actions by themselves. Call it only when
  returning to sign-in (see "When an action fails" and "Sign-in").

## Scripts that build the scene or read rows without the Inspector

A game can create the GS2 objects and read rows from its own scripts instead of placing generated components.

- Add the components of "Scene" to a GameObject that is not active yet, set their fields (`Gs2ClientHolder`'s
  environments and active environment name, `Gs2AutoLoginAction.accountNamespace` and `persistAccount`), then activate
  it: `AddComponent` on an active GameObject runs `Awake` and `OnEnable` at once, before the script sets anything.
  Add listeners through the event properties (`Gs2AutoLoginAction.OnAutoLoginCompleteEvent.AddListener(...)`, from
  io.gs2.bind 2026.12.3) and remove them when the listener goes away.
- Read a row with its Binder factory (`Default<Type>BinderFactory.Instance.CreateAsync(...)`, or `CreateScopedAsync` for
  a type read under a parent row) and a list with `<Type>BinderCollection.CreateFrom...Async(...)`, passing
  `Gs2ClientHolder.Instance.Gs2` and the game session. `Subscribe` tells the script after each change; dispose each
  Binder and collection when the script no longer needs it. As with handlers, do not call `Reload` or `Invalidate`
  after an action.
- A generated method whose name contains a resource id (when one type reads two resources of the same kind) keeps that
  name for good, so that scenes saved with it keep working. Call such methods from one class of the game and give them
  the game's own names there.

## Verify

1. If the Editor is in Play mode, exit it before `codegen unity`: scripts that change while playing may not
   be imported until Play mode ends (Preferences > General > Script Changes While Playing). After
   `codegen unity`, let Unity import and compile (focus the Editor, or Assets > Refresh; from an editor script,
   call `AssetDatabase.Refresh()` and wait until `EditorApplication.isCompiling` is false), and check that the
   Console shows no compile error. An editor script also calls `UnityEditor.PackageManager.Client.Resolve()` after
   each `codegen unity`, which can change `Packages/manifest.json`: `AssetDatabase.Refresh()` does not install
   packages, and until they are installed, the generated code fails to compile with missing GS2 types.
   When `codegen unity` says it added, raised or removed a package in `Packages/manifest.json`, Unity can show a
   modal "Missing Signature" dialog for the GS2 packages as it installs them. Until a person closes it, the Editor
   answers nothing: editor scripts and Unity commands time out and the Editor looks unreachable. It does not close on
   its own, so do not wait for it: as soon as the first script or command after the install times out, ask the user to
   close it (the packages are GS2's own), then go on. To check that a dialog is what stops the Editor, sample the
   Editor process (`sample <pid>` on macOS): its main thread waits in `ContainerWindow::MakeModal`.
   Code that runs in the same call as the refresh, or before the domain reload that follows the compile, still runs
   the old assemblies, with no error: an editor method that uses what `codegen unity` or you just added runs as it
   was before. Refresh in one call and end it (the reload can drop the connection that made the call). In a later
   call, check that `EditorApplication.isCompiling` is false and that a type or method you added is found by
   reflection, and only then run code that uses it; check its result (a prefab or scene it should write), not only
   the absence of errors.
2. Enter Play mode and wait for sign-in: the `Initialized` property of the scene's `Gs2GameSessionHolder` (also
   `Gs2GameSessionHolder.Instance`) turns true when it has finished, just before `Gs2AutoLoginAction` invokes
   `onAutoLoginComplete` (the C# event `OnAuthenticationComplete`). A handler has loaded its row
   when its `HasValue` is true, and a list handler its rows when its `IsLoaded` is true; a list's `Count` can be
   0 while it reloads. Then check that the Console shows no error and no warning from the generated components,
   which name a handler or loader they lack, besides `<Button>: <Method> failed:` for a refusal you provoked. An empty `_target` or `_button` logs nothing.
3. Look at the screen (a screenshot), not only at the values the components send: an unwired event, an empty
   target or a gauge without a sprite shows nothing.

## This project

Active Environment Name of `Gs2ClientHolder`: `GS2Studio` unless `deploy unity-environment --name` sets another. `Assets/GS2Studio/Gs2Environment.asset` is not written yet: `deploy unity-environment` writes it and names it here.

Handler fields to set, each with the values the project gives it: the ids of the rows it deploys, of the rows
conditions read, and of the rows its actions name with a literal value. A field with no value listed takes an id
listed for the handler of the type it names, or a value the DSL's action transforms compute
(REFERENCE.md "Rows in the game"). Ask the user when unsure.

- `CharacterHandler`: `_id` = `archer` or `healer` or `knight` or `mage`, `_propertyId`
- `CharacterRateHandler`: `_rarity`, `_character`
- `CharacterRecruitHandler`: `_id` = `archer` or `healer` or `knight` or `mage`
- `CurrencyTypeHandler`: `_id` = `JPY` or `USD` or `XXX`
- `GachaHandler`: `_id` = `standard`
- `GachaOfferHandler`: `_id`
- `GachaPoolHandler`: `_id`
- `GachaPoolRarityRateHandler`: `_pool`, `_rarity`
- `GachaRarityHandler`: `_id` = `common` or `rare`
- `GachaRarityRateHandler`: `_gacha`, `_rarity`
- `ScheduleHandler`: `_id` = `closed-season` or `guild-season` or `happy-hour` or `open-season` or `ranking-contest`, `_trigger` = `happy-hour` or `ranking-contest`
- `StoreProductHandler`: `_id` = `coin_large` or `coin_medium` or `coin_small` or `happy_hour_pack` or `potion_pack` or ...
- `StoreProductListHandler`: `_showcaseName`
- `StoreProductPricesHandler`: `_storeProduct`, `_currencyType`
- `TriggerHandler`: `_id` = `happy-hour`
- `TriggerPullHandler`: `_id` = `happy-hour`
- `WalletHandler`: `_slot` = `0`

Handlers that also need GS2 keys no Inspector field supplies: a script of the game passes them, and until it does the
handler loads nothing and logs a warning that names the missing keys.

- `CharacterHandler`: call `SetSdkKeys(...)` with, in order, the `itemName` of the GS2 inventory `ItemSet`, the `itemSetName` of the GS2 inventory `ItemSet`
- `ScheduleHandler`: call `SetSdkKeys(...)` with the `triggerName` of the GS2 schedule `Trigger`
- `TriggerHandler`: call `SetSdkKeys(...)` with the `triggerName` of the GS2 schedule `Trigger`

Button actions, condition components and the other components that read a row of another type (see "Screen states"):

- `CharacterCollection`: active toggles `CharacterCollectionOwnsAnyActiveToggle`
- `Character`: button actions `CharacterTrainButton`; interactables `CharacterLevelInteractable`, `CharacterUnregisteredInteractable`; active toggles `CharacterAcquiredActiveToggle`, `CharacterLevelActiveToggle`, `CharacterUnacquiredActiveToggle`; gauges `CharacterExperienceGauge` (reads the `CharacterExperience` row of the nearest handler)
- `CharacterRecruit`: button actions `CharacterRecruitRecruitButton`
- `FreeDeposit`: button actions `FreeDepositDepositButton`
- `Gacha`: button actions `GachaBuyButton`
- `PaidDeposit`: button actions `PaidDepositDepositButton`
- `Schedule`: active toggles `ScheduleAbsoluteActiveToggle`, `ScheduleRelativeActiveToggle`
- `Trigger`: button actions `TriggerClearButton`, `TriggerExtendButton`; interactables `TriggerTriggeredInteractable`; active toggles `TriggerTriggeredActiveToggle`
- `TriggerPull`: button actions `TriggerPullPullButton`

Properties only the rows of some lists get: a row a `<Type>Handler` loads by its id never gets them and keeps their
default values. Show them only in the items of the lists named, and do not read them from that handler's `Model`.

- `StoreProduct`: `Count` (`StoreProductListHandler` with `_axis` = `ShowcaseShopCurrencyMaster`)

Properties no generated code writes: GS2 does not return them to the game, or nothing reads them back, so a script that
reads them from a handler's `Model` or a list item always gets their default values. Do not show them or make the game
depend on them; read such a value through the GS2 SDK where the SDK returns it.

- `Schedule`: `AnchorTimestamp`, `ActiveDays`, `InactiveDays`

Generated namespaces: `GS2Studio.Generated.<Type>` for a type's model, handlers and `<Type>OverlayLoader`, `GS2Studio.Generated.<Type>.UI` for its UI components, and `GS2Studio.Generated.Runtime` for `Gs2HolderRuntimeContextProvider`, `Gs2StudioAccount`, `Gs2StudioActionFailures` and `Gs2StudioNamespaces`.

GS2 namespaces this project deploys, by package: the names a script passes when it calls the GS2 SDK directly. A
script reaches a namespace through the service's SDK name without `Gs2`, so `Gs2Friend` namespace `Friend` is
`gs2.Friend.Namespace("Friend")`.

- `foundation-economy-character`: `Gs2Experience` namespace `CharacterExperience`, `Gs2Inventory` namespace `Character`
- `foundation-economy-character-demo`: `Gs2Exchange` namespace `CharacterRecruit`, `Gs2Exchange` namespace `CharacterTrain`
- `foundation-economy-character-dictionary`: `Gs2Dictionary` namespace `CharacterDictionary`
- `foundation-economy-currency`: `Gs2Money2` namespace `Currency`
- `foundation-economy-currency-demo`: `Gs2Exchange` namespace `CurrencyGrant`
- `foundation-economy-schedule`: `Gs2Schedule` namespace `Schedule`
- `foundation-economy-schedule-demo`: `Gs2Exchange` namespace `TriggerClear`, `Gs2Exchange` namespace `TriggerExtend`, `Gs2Exchange` namespace `TriggerPull`
- `micro-shop-character-gacha`: `Gs2Lottery` namespace `CharacterGacha`, `Gs2Showcase` namespace `CharacterGacha`
- `micro-shop-currency`: `Gs2Showcase` namespace `ShopCurrency`

The same names are constants of `Gs2StudioNamespaces`, by service, such as `Gs2StudioNamespaces.Gs2Friend.Friend`:
pass those instead of string literals, so a namespace the DSL renames or removes stops the build instead of the game.

No template label of this project is fixed text, so the game supplies its headings (see "Language").

No localized text of this project names a locale; choose fonts for the languages the game shows (see "Language").
