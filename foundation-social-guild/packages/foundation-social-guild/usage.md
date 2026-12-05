# foundation-social-guild

Guilds players create and join, kept by GS2-Guild in the namespace `Guild`. A `Guild` row is one kind of guild (a GS2
guild model: its capacity, its roles and how members come and go); a `GuildRole` row is one role, with the GS2 policy
that says what a member of that role may do for the guild. The package has types and two transforms, and no button
or generated method: the game creates, joins, leaves and runs a guild through the GS2 SDK (see "In the game").

## In the DSL

- The package ships no row. Author one `GuildRole` row per role and one `Guild` row per kind of guild, with
  `guildMasterRole` (the creator's role) and `guildMemberDefaultRole` (the role of everyone who joins).
- `policyDocument` is a GS2 policy in JSON, the same form as a GS2 user's policy. A member acts for the guild with a
  guild token (GS2's Assume), and GS2 checks each call made with it against the member's role. A role never gives
  more than the player's own sign-in may do. Start from GS2's minimum policies
  ([Example policy document](https://docs.gs2.io/microservices/guild/#example-policy-document)):

  - a guild master:

    ```json
    {"Version": "2016-04-01", "Statements": [{"Effect": "Allow", "Actions": ["Gs2Guild:Describe*", "Gs2Guild:Get*",
      "Gs2Guild:AcceptRequest", "Gs2Guild:RejectRequest", "Gs2Guild:DeleteMember", "Gs2Guild:DescribeIgnoreUsers",
      "Gs2Guild:AddIgnoreUser", "Gs2Guild:GetIgnoreUser", "Gs2Guild:DeleteIgnoreUser", "Gs2Gateway:SetUserId"],
      "Resources": ["*"]}]}
    ```

  - a member:

    ```json
    {"Version": "2016-04-01", "Statements": [{"Effect": "Allow", "Actions": ["Gs2Guild:Describe*", "Gs2Guild:Get*",
      "Gs2Guild:PromoteSeniorMember", "Gs2Gateway:SetUserId"], "Resources": ["*"]}]}
    ```

  Add to the master's what the game lets the master do besides: `Gs2Guild:UpdateGuild` to change the guild's display
  name or join policy, `Gs2Guild:UpdateMemberRole` to change a member's role, `Gs2Guild:DeleteGuild` to delete the
  guild. `Gs2Gateway:SetUserId` lets the guild session receive notifications (a request arrived, a member changed):
  keep it in every role, because the SDK's `AssumeAsync` always calls it and fails when the role denies it. A refused call fails with `auth.verify.permission.error.<action>`, such as
  `auth.verify.permission.error.Gs2Guild:UpdateGuild`. Do not leave a policy empty.
- `IncreaseGuildCapacity` raises one guild's capacity (`guildName`, usually a placeholder the game sends in the
  action's `config`), and `VerifyGuildMembership` passes while the player belongs to that guild.

## In the game

- `gs2` below is `Gs2.Unity.Util.Gs2ClientHolder.Instance.Gs2`, `session` the signed-in game session, and `kind` the
  `Guild` row id. From `var me = gs2.Guild.Namespace("Guild").Me(session);`:
  - create: `await me.CreateGuildAsync(kind, displayName, joinPolicy, ...)`, where `joinPolicy` is `"anybody"` (who
    sends a request joins at once) or `"approval"` (a member with `Gs2Guild:AcceptRequest` accepts it);
  - ask to join: `await me.SendRequestAsync(kind, guildName, metadata)`;
  - leave: `await me.JoinedGuild(kind, guildName).WithdrawGuildAsync()`.
- To act for the guild (accept a request, change the join policy), take a guild session with
  `var guildSession = await me.AssumeAsync(gatewaySetting, kind, guildName);` (the overload that takes a
  `Gs2.Unity.Util.GatewaySetting` first; it is an extension method, so add `using Gs2.Unity.Gs2Guild.Domain.Model;`).
  Then `gs2.Guild.Namespace("Guild").GuildGameSession(kind, guildSession)` gives the guild's calls, such as
  `.ReceiveMemberRequest(fromUserId).AcceptAsync()` and `UpdateGuildAsync(..., displayName, joinPolicy, ...)`. The
  SDK also registers the guild token for notifications (`Gs2Gateway:SetUserId`), checked against the member's role as
  the policies above allow. It does so also when the gateway setting is `null`, which it replaces with the default
  setting (gateway namespace `default`).
- Read the guild a player belongs to through the guild session: `await gs2.Guild.Namespace("Guild")
  .GuildGameSession(kind, guildSession).ModelAsync()`. `gs2.Guild.Namespace("Guild").Guild(kind, guildName)
  .ModelAsync(gameSession)` takes the class `Gs2.Unity.Util.GameSession`, while `Gs2GameSessionHolder.Instance
  .GameSession` is typed `IGameSession`: after the generated sign-in it holds a `GameSession`, so cast it
  (`(GameSession)Gs2GameSessionHolder.Instance.GameSession`).
- GS2 refuses to let a member leave when no member of the guild's `guildMasterRole` would remain
  (`guild.guild.members.master.error.require`), also when the master is the only member. Before the master leaves,
  give another member the master's role from the guild session with `UpdateGuildMemberRoleAsync(accessToken,
  targetUserId, roleName)`, passing `guildSession.AccessToken.Token` (the SDK sends the guild session's token in any
  case). When the `Guild` row's `maxConcurrentGuildMasterCount` allows only one master, change both members' roles
  in one `BatchUpdateGuildMemberRoleAsync`, which needs `Gs2Guild:BatchUpdateMemberRole` in the master's policy
  besides the additions above. A master alone deletes the guild instead (`DeleteGuildAsync()` on the guild session),
  which takes every member out of it.
- The package's live demo (`foundation-social-guild/live-demo/unity/Assets/Showroom/GuildRoleLobbyPanel.cs` in
  `github:gs2io/gs2-studio-package`) creates, searches, joins, leaves and accepts requests with the SDK's lower-level
  clients (request objects, and an Assume with no gateway setting) instead; either way works.
- A `GuildHandler` reads the guild the player belongs to: set its `_joinedGuildName` field to the guild's name and
  pass the `Guild` row id with `SetSdkKeys(...)`. While either is missing it loads nothing and says nothing. A
  `templateLabel` that inserts a value (such as the capacity) shows nothing until the row has loaded, unless it gives
  `fallbackText`; only a label with no inserted value shows without the row.
