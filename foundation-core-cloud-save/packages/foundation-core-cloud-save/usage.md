# foundation-core-cloud-save

A copy of a player's data, kept by GS2-Datastore in the namespace `CloudSave`: settings, and data that only the device
holds, so that the player gets it back on another device or after reinstalling the game. Each `CloudSaveData` row is
one piece of data the game saves, and its id is the data's name.

## In the DSL

- The package ships the namespace and no row. Author a row for each piece of data the game saves, such as
  `instance(cloudSave.type("CloudSaveData"), "settings", {})`. The row adds nothing to GS2: it gives the generated
  code the data's name, to show the data's state. The game can save under a name without a row.
- The namespace is `CloudSave`: give no GS2-Datastore namespace of your own that name.

## What not to keep here

The game uploads the data from the device, and GS2 keeps whatever bytes it receives: a player can rewrite the data
with a modified client. Keep nothing that makes a player stronger or richer here, such as items, currency, levels or
records. Keep those in the GS2 services that check every change on the server (`foundation-economy-inventory`,
`foundation-economy-currency`, `foundation-economy-character` and the like), and keep here only what a player gains
nothing by rewriting: settings, the order of a list, notes, the state of a tutorial.

## In the game

The package has no button for saving or loading. Call the GS2 SDK from the game's code, with `gs2` the `Gs2Domain` and
`session` the signed-in game session:

```csharp
// Save: makes the data "settings" the first time and replaces it afterwards.
await gs2.Datastore.Namespace("CloudSave").Me(session).UploadAsync(
    "private", new List<string>(), Encoding.UTF8.GetBytes(json), "settings", true);

// Load.
try
{
    var bytes = await gs2.Datastore.Namespace("CloudSave").Me(session).DataObject("settings").DownloadOwnAsync();
    // Restore from bytes.
}
catch (Gs2.Core.Exception.NotFoundException)
{
    // Nothing can be read under this name: never saved, deleted, or its first save never finished.
}
```

- `UploadAsync(scope, allowUserIds, data, name, updateIfExists)`:
  - `scope` decides who can read the data. `private`: only the player. `protected`: the player and the players whose
    user IDs are in `allowUserIds`. `public`: any player. A copy of the player's own data is `private`, with an
    empty `allowUserIds`.
  - `name` is the data's name, the row id. Pass `updateIfExists` `true` to replace the data saved under that name;
    without it, saving again under a name already used fails.
  - The data is at most 10 MB.
- `DownloadOwnAsync()` returns the bytes of the last save that finished; a save that started and did not finish leaves
  those readable. A save that throws may have finished all the same, for its answer can be lost after GS2 kept the
  data: GS2 then holds either the earlier copy or the new one, and a load tells which. `DownloadOwnAsync()` throws
  `NotFoundException` when nothing can be read under that name (never saved, deleted, or a first save that never
  finished), and treat only that as "no data". Any other exception, such as a lost connection, says nothing of what is
  saved: do not save the device's data over it then, or the player loses the copy on GS2. Save again only after a
  load that succeeded or failed with `NotFoundException`.
- Write a version into the data. Read data of a version newer than the game's as unreadable and do not save over it,
  or an older client erases what a newer one saved; data that no version of the game can read may count as no data.

## The rows in the game

- `status` (`ACTIVE` once saved, `UPLOADING` while a save has not finished, `DELETED` once deleted), `generation`
  (changed by each save, empty while a save has not finished) and `updatedAt` are the data's state, read without its
  contents.
- A `CloudSaveDataListHandler` lists every piece of data GS2 keeps for the player in the namespace, reading the state of
  each from GS2, whatever its `status`: data whose save has not finished, a first save that never finished included,
  shows `UPLOADING`, and deleted data `DELETED`.
- A `CloudSaveDataHandler` needs, besides its Inspector field `_id` (the row id), a script's call to `SetSdkKeys(...)`
  with the same name, the `dataObjectName` of the GS2 data, and it loads nothing until both are set. It then shows the
  state the SDK already holds for that name: from a save, a load or a list in the session. Its values are empty until
  one of them, and follow each afterwards.
