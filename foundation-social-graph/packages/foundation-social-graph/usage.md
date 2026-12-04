# foundation-social-graph

Connections between players, kept by GS2-Friend in the namespace `Friend`. Every type is the signed-in player's user
data:

- `Profile`: the player's own profile, in three texts: `publicProfile` (shown to every player), `followerProfile`
  (shown to followers) and `friendProfile` (shown to friends). A `ProfileHandler` always reads the signed-in player's
  profile: its `_id` only names the row (any id, such as `profile`) and chooses no player.
- `Friend`: one row per friend. Its `id` is the friend's user ID. `isFriend` is true on every row of the friend list;
  a handler keyed to another player loads a row with `isFriend` false.
- `Follow`: one row per player the player follows. Its `id` is that player's user ID. `following` is true on every row
  of the follow list; a handler keyed to a player not followed loads a row with `following` false.
- `SendFriendRequest`: one row per friend request the player has sent. Its `id` is the recipient's user ID.
- `ReceiveFriendRequest`: one row per friend request the player has received. Its `id` is the sender's user ID.

## In the DSL

- The package ships no row and needs none: there is no master data to author.
- Each type has generated methods that call GS2-Friend for its row:

  | Type | Method | What it does |
  | --- | --- | --- |
  | `ReceiveFriendRequest` | `Accept()`, `Reject()` | Accepts or rejects the request. Accepting makes the sender a friend. |
  | `SendFriendRequest` | `SendRequest(withProfile)` | Sends a friend request to the row's player. |
  | `SendFriendRequest` | `CancelRequest()` | Withdraws the request while it is pending. |
  | `Friend` | `DeleteFriend()` | Removes the friend. |
  | `Follow` | `Unfollow()` | Stops following the row's player. |
  | `Follow` | `Follow()` | Follows the row's player. |
  | `Profile` | `UpdateProfile(publicProfile, followerProfile, friendProfile)` | Replaces the player's profile. |

- The package ships these buttons, which call the method for their row: `AcceptButton` and `RejectButton` on
  `ReceiveFriendRequest`, `SendRequestButton` and `CancelRequestButton` on `SendFriendRequest`, `DeleteFriendButton`
  on `Friend` and `FollowButton` and `UnfollowButton` on `Follow`. Reuse them instead of adding your own.
- There is no button for `UpdateProfile`: a button without arguments would clear all three texts. Call it from the
  game's code, or add a `UiItem.buttonAction` on `Profile` that binds all three arguments.

## In the game

- Show the rows with the generated handlers, such as a `FriendListHandler` or a `ReceiveFriendRequestListHandler`.
  A row's user ID is `Id.Value` of its binder.
- Put a button, such as `ReceiveFriendRequestAcceptButton`, under a row of a list. From code, call the method on the
  row's binder (`Binder` of the row's handler), such as `await binder.Accept()`. The lists follow the result by
  themselves: do not call `Reload` or `Invalidate` after an action.
- GS2-Friend has no way to find a player: no search by name and no recommended players. A player reaches another by
  their user ID, so the game shows each player their own user ID as a friend code (`UserId` of the signed-in
  `IGameSession`) and lets them enter one they were given, or takes the ID from a list another package shows, such as
  a ranking. The items below start from such an ID.
- To follow a player who is in no list (found through a ranking, say), place a `FollowHandler` and give it that
  player's user ID twice: `SetKeys(targetUserId)` and `SetSdkKeys(targetUserId)`. Its row loads even while the player
  is not followed, with `following` false; then a `FollowFollowButton` under it, or
  `await handler.Binder.Follow()` once the handler has raised `Bound`, follows the player. The row and the follow list
  pick up the result by themselves. A `FollowUnfollowButton` under the same handler stops following; to show only the
  button that applies, add a `UiItem.activeToggle` on `following` in your own package.
- To send a friend request the same way, place a `SendFriendRequestHandler` and give it the player's user ID with
  `SetKeys` and `SetSdkKeys`. Its row loads even while no request is pending; then a
  `SendFriendRequestSendRequestButton` under it, or `await handler.Binder.SendRequest()` once the handler has raised
  `Bound`, sends the request, and a `SendFriendRequestCancelRequestButton` withdraws it.
- A `FriendHandler` keyed the same way tells whether a player is a friend (`isFriend`), and a
  `FriendDeleteFriendButton` under it removes the friend.
- `SendRequest`'s `withProfile` only asks GS2 to return the recipient's public profile with the request. No type of
  this package reads it, and the sent-request list shows the request either way: leave it out.
- `UpdateProfile` replaces all three texts: one you leave out is cleared. To change one, pass the other two as they
  are, from `PublicProfile`, `FollowerProfile` and `FriendProfile` of the `Profile` binder (the `Binder` of a
  `ProfileHandler`):

  ```csharp
  await profile.UpdateProfile(
      publicProfile: newPublicProfile,
      followerProfile: profile.FollowerProfile,
      friendProfile: profile.FriendProfile);
  ```

## Other players' profiles

No type of the package holds another player's profile. Read another player's public profile through the GS2 SDK:
`await gs2.Friend.Namespace("Friend").User(userId).PublicProfile().ModelAsync()`, where `gs2` is
`Gs2.Unity.Util.Gs2ClientHolder.Instance.Gs2`; its `PublicProfile` is the text. GS2 answers an id with no player with
an empty profile, not an error, so an empty text can also mean a mistyped id.
