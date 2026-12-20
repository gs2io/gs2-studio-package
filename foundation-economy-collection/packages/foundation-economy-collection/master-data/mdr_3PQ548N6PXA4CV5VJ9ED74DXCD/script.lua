-- Runs before GS2-Inventory adds an acquired collection item, so that a player keeps one of each kind.
-- The first of a kind the player does not own yet is kept; every other one becomes piecesPerDuplicate pieces of the kind,
-- read from the item model's metadata. The pieces are acquired in the same transaction as the item (the script and
-- inventory namespaces both commit atomically), so a refused purchase takes them back with it.

-- Must equal the name of the package's simple inventory model of pieces.
local PIECE_INVENTORY = 'CollectionPiece'

local namespace_name = args['namespace']['name']
local item_name = args['acquireItemName']

-- GS2 omits itemSets when the player holds none of the kind.
local owned = false
for _, item_set in ipairs(args['itemSets'] or {}) do
    if item_set['itemName'] == item_name and item_set['count'] > 0 then
        owned = true
    end
end

local keep = owned and 0 or 1
local duplicates = args['acquireCount'] - keep
if duplicates <= 0 then
    result = { permit = true }
    return
end

local model = gs2('inventory').get_item_model({
    namespaceName = namespace_name,
    inventoryName = args['inventory']['inventoryName'],
    itemName = item_name,
})
if model.isError then
    fail(model.statusCode, model.errorMessage)
end
local metadata = model.result.item.metadata
local pieces_per_duplicate = tonumber(metadata)
-- A malformed value refuses the acquisition rather than giving a guessed number of pieces.
if pieces_per_duplicate == nil or pieces_per_duplicate < 1 or pieces_per_duplicate % 1 ~= 0 then
    fail('BadRequest', 'piecesPerDuplicate of ' .. item_name .. ' is not a whole number of 1 or more: ' .. tostring(metadata))
end

transaction.execute({
    consumeActions = {},
    acquireActions = {
        transaction.service('inventory').acquire.acquire_simple_items_by_user_id({
            namespaceName = namespace_name,
            inventoryName = PIECE_INVENTORY,
            userId = args['userId'],
            acquireCounts = { { itemName = item_name, count = pieces_per_duplicate * duplicates } },
        }),
    },
})
result = { permit = true, overrideAcquireCount = keep }
