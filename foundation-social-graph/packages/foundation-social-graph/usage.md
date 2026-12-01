# foundation-social-graph

Connections between players, kept by GS2-Friend in the namespace `Friend`. Every type is the signed-in player's user
data:

- `Profile`: the player's own profile, in three texts: `publicProfile` (shown to every player), `followerProfile`
  (shown to followers) and `friendProfile` (shown to friends).
- `Friend`: one row per friend. Its `id` is the friend's user ID.
- `Follow`: one row per player the player follows. Its `id` is that player's user ID.
- `SendFriendRequest`: one row per friend request the player has sent. Its `id` is the recipient's user ID.
- `ReceiveFriendRequest`: one row per friend request the player has received. Its `id` is the sender's user ID.

## In the DSL

- The package ships no row and needs none: there is no master data to author.
- The types have no generated methods and no buttons. Change the connections from the game's code (below).

## In the game

- Show the rows with the generated handlers, such as a `FriendListHandler` or a `ReceiveFriendRequestListHandler`.
  A row's user ID is `Id.Value` of its binder.
- Follow, send friend requests, answer them and update the profile by calling GS2-Friend through the GS2 SDK, with
  the namespace name `Friend`:

  ```csharp
  var gs2 = Gs2.Unity.Util.Gs2ClientHolder.Instance.Gs2;
  var me = gs2.Friend.Namespace("Friend").Me(Gs2.Unity.Util.Gs2GameSessionHolder.Instance.GameSession);

  // Follow a player, and stop following them.
  await me.Follow(withProfile: true).FollowAsync(targetUserId);
  await me.Follow(withProfile: true).FollowUser(targetUserId).UnfollowAsync();

  // Send a friend request, and cancel it while it is pending.
  await me.SendRequestAsync(targetUserId);
  await me.SendFriendRequest(targetUserId).DeleteRequestAsync();

  // Accept or reject a friend request received from fromUserId.
  await me.ReceiveFriendRequest(fromUserId).AcceptAsync();
  await me.ReceiveFriendRequest(fromUserId).RejectAsync();

  // Remove a friend.
  await me.Friend(withProfile: true).DeleteFriendAsync(targetUserId);

  // Update the player's profile.
  await me.Profile().UpdateProfileAsync(
      publicProfile: publicProfile,
      followerProfile: followerProfile,
      friendProfile: friendProfile);
  ```

  - `targetUserId` of `FollowUser`, `SendFriendRequest` and `DeleteFriendAsync` is the `Id.Value` of the `Follow`,
    `SendFriendRequest` or `Friend` row; `fromUserId` is the `Id.Value` of the `ReceiveFriendRequest` row. The user
    ID of a player to follow or to send a request to comes from elsewhere in the game, such as a ranking.
  - `UpdateProfileAsync` replaces all three texts: one you leave out is cleared. To change one, pass the other two
    as they are, from `PublicProfile`, `FollowerProfile` and `FriendProfile` of the `Profile` binder (the `Binder`
    of a `ProfileHandler`).
  - Without UniTask (`GS2_ENABLE_UNITASK`), call the `...Future` methods instead, such as `FollowFuture` and
    `AcceptFuture`.
