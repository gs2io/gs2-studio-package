# micro-economy-skill-tree

A skill tree whose nodes a character of `foundation-economy-character` unlocks. Each `SkillNode` row is one node (a
GS2 skill tree node model) with its unlock costs and prerequisite nodes; the overlay of `Character` adds the nodes the
character has unlocked.

## In the DSL

- The package ships no node. Author one `SkillNode` row per node, with
  `instance(skillTree.type("SkillNode"), "<id>", { releaseConsumeActions: [], premiseNodes: [...] })`, or with an
  overlay of `SkillNode` when you add properties to it (a display name, a cost) and append the unlock costs to
  `releaseConsumeActions` with `actionPropertyTransforms`.
- `premiseNodes` lists the row ids of the nodes that must be unlocked first. GS2 checks them on every unlock, paid or
  free.
- A node is unlocked per character: the unlock state lives under the character's `propertyId`.
- The transforms `ReleaseSkillNode` and `RestrainSkillNode` are for rewards and operations of your own, not for the
  player's unlock. GS2 runs neither the node's `releaseConsumeActions` nor its verify actions for them, and
  `RestrainSkillNode` refunds nothing:
  - `ReleaseSkillNode` unlocks a node for free, for example as a quest reward.
  - `RestrainSkillNode` locks a node again, for example in a reset you grant.

  Calling `ReleaseSkillNode` from a GS2-Exchange rate model whose cost is less than the node's lets a player skip the
  node's cost. Unlock a node the player pays for with `Release` (below) instead.

## In the game

- A player unlocks a node with the package's `SkillNodeReleaseButton` (surface key `ReleaseButton` on `SkillNode`),
  which calls the generated method `Release` on the node's row. GS2 runs the node's `releaseConsumeActions` (its cost)
  in one transaction and checks its `premiseNodes`: a node whose cost the player cannot pay, or
  whose prerequisites are still locked, is not unlocked, and the refusal reaches the button's `OnFailed`.
- Put the button below a `SkillNodeHandler` whose Inspector fields are `_id`, the node's row id, and `_owner`, the
  character's `propertyId`, or below a `SkillNodeListItemHandler` in the item prefab of a `SkillNodeListHandler`
  whose `_owner` is set. `Release` unlocks the node for that character, the same one whose `released` the handler
  reads, and takes no argument from the button.
- `released` is true once the character has unlocked the node: wire an `activeToggle` or `interactable` of your own on
  it to hide or disable the button of an unlocked node.
