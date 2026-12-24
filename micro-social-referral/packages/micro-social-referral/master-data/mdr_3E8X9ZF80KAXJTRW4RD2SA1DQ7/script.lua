local NAMESPACE = 'Referral'
local REWARD_NAMESPACE = 'ReferralReward'
local ACCOUNT_NAMESPACE = 'Account'
local ENTER_RATE = 'enter'
local REFEREE_RATE = 'referee'
local REFERRER_RATE = 'referrer'
local REFERRED_BY = 'referredBy'
local ENTER_LOCK_SECONDS = 10
-- Shared by the code entry and settlement scripts of micro-social-referral, after a header that names what the package
-- deploys. Who referred a player is a GS2-Experience status per referrer, its propertyId the referrer's user ID and its
-- experience 1. No client can raise an experience, but a client can make any number of its own statuses of experience 0,
-- and reading a status by its key makes one when there is none. So records are only listed, every page of them, and no
-- script reads another player's status by its key: only a player's own client can make their list long. What a
-- settlement does for one side is a rate model of the reward namespace, which no client can exchange: count up the side's
-- counter (refused past maxValue), then send the side's message.

-- Pages of statuses read before giving up; each holds 1000.
local MAX_STATUS_PAGES = 10

-- GS2 user IDs are lowercase UUIDs. Only lowercase passes, so that a code in capitals cannot pass for another player.
local HEX = '[0-9a-f]'
local USER_ID = '^' .. HEX:rep(8) .. '%-' .. HEX:rep(4) .. '%-' .. HEX:rep(4) .. '%-' .. HEX:rep(4) .. '%-' .. HEX:rep(12) .. '$'

local function is_user_id(value)
    return type(value) == 'string' and value:match(USER_ID) ~= nil
end

-- The user IDs of the players who referred user_id, or nil when they could not be read in MAX_STATUS_PAGES pages.
local function referrers_of(user_id)
    local referrers = {}
    local page_token = nil
    for _ = 1, MAX_STATUS_PAGES do
        local read = gs2('experience').describe_statuses_by_user_id({
            namespaceName = NAMESPACE,
            experienceName = REFERRED_BY,
            userId = user_id,
            pageToken = page_token,
            limit = 1000,
        })
        if read.isError then
            return nil
        end
        for _, status in ipairs(read.result.items or {}) do
            if (status.experienceValue or 0) >= 1 then
                table.insert(referrers, status.propertyId)
            end
        end
        page_token = read.result.nextPageToken
        if page_token == nil or page_token == '' then
            return referrers
        end
    end
    return nil
end

-- Whether referrer_id referred user_id, or nil when it could not be read.
local function referred_by(user_id, referrer_id)
    local referrers = referrers_of(user_id)
    if referrers == nil then
        return nil
    end
    for _, referrer in ipairs(referrers) do
        if referrer == referrer_id then
            return true
        end
    end
    return false
end

local function decode(text)
    local decoded = util.json_to_table(text, true)
    if decoded.isError then
        return nil
    end
    return decoded.result
end

-- A reward runs for whoever opens the message, with #{userId} as that player. Any other placeholder would take its value
-- from the config the opening client sends.
local function only_user_placeholder(request)
    local rest = request:gsub('#{userId}', '')
    return rest:find('#{', 1, true) == nil
end

-- One side of a settlement, read from the rate model `name` of the reward namespace: `count_up` is the request of its
-- count up, `message` the request of its message and `rewards` the acquire actions after it. Returns nil and 'unread'
-- when it could not be read, nil and 'misconfigured' when it is not what the package deploys or holds a value GS2 would
-- refuse when the message is sent.
local function side_of(name)
    local read = gs2('exchange').get_rate_model({ namespaceName = REWARD_NAMESPACE, rateName = name })
    if read.isError then
        return nil, 'unread'
    end
    local consumes = read.result.item.consumeActions or {}
    local acquires = read.result.item.acquireActions or {}
    if #consumes ~= 1 or consumes[1].action ~= 'Gs2Limit:CountUpByUserId'
        or #acquires < 1 or acquires[1].action ~= 'Gs2Inbox:SendMessageByUserId' then
        return nil, 'misconfigured'
    end
    local count_up = decode(consumes[1].request)
    local message = decode(acquires[1].request)
    if count_up == nil or message == nil then
        return nil, 'misconfigured'
    end
    local days = type(message.expiresTimeSpan) == 'table' and message.expiresTimeSpan.days or nil
    -- GS2-Inbox takes metadata of 1 to 4096 bytes.
    if type(count_up.maxValue) ~= 'number' or count_up.maxValue < 1
        or type(message.metadata) ~= 'string' or message.metadata == '' or #message.metadata > 4096
        or type(days) ~= 'number' or days < 1 or days > 365 then
        return nil, 'misconfigured'
    end
    local rewards = {}
    for index = 2, #acquires do
        if not only_user_placeholder(acquires[index].request) then
            return nil, 'misconfigured'
        end
        table.insert(rewards, { action = acquires[index].action, request = acquires[index].request })
    end
    -- GS2-Inbox takes at most 100 acquire actions in a message.
    if #rewards > 100 then
        return nil, 'misconfigured'
    end
    return { count_up = count_up, message = message, rewards = rewards }
end

-- Whether the side's counter of user_id reached its maxValue, or nil when it could not be read. GS2 makes the counter
-- with no count when there is none; the name is fixed, so that makes at most one counter per player.
local function at_limit(side, user_id)
    local read = gs2('limit').get_counter_by_user_id({
        namespaceName = side.count_up.namespaceName,
        limitName = side.count_up.limitName,
        userId = user_id,
        counterName = side.count_up.counterName,
    })
    if read.isError then
        return nil
    end
    return (read.result.item.count or 0) >= side.count_up.maxValue
end

-- Run by the acquire action of the transform SettleReferral, inside the transaction of a milestone of the game, for the
-- player in args.userId. It settles the player's referral when the player was referred by exactly one player, has not
-- settled and is not also that player's referrer: it counts the player and sends the player's reward message, and does
-- the same for the referrer while the referrer is below the limit. Otherwise it counts and sends nothing; its reads may
-- leave the player's own counter without a count, which GS2 makes for a key it does not find.
--
-- When the milestone's namespace has transactionSettingV2, these writes commit with its transaction and are dropped
-- when it fails. Neither an error nor fail() stops that transaction or takes back a write made before it, so everything
-- is read and checked before the first write, and the outcome only goes into the result. GS2 checks a count up's limit
-- again when the transaction commits: when another transaction counted the same counter in between (two milestones of
-- the player at once, or two referred players of a referrer one below the limit), it refuses the later commit,
-- milestone and all, and that milestone sent again finds the player settled or the referrer at the limit. It refuses the
-- later commit too when two referred players of one referrer settle at once, as both change the referrer's friends; sent
-- again, that milestone settles.

local function count_up(side, user_id)
    local request = side.count_up
    local counted = gs2('limit').count_up_by_user_id({
        namespaceName = request.namespaceName,
        limitName = request.limitName,
        counterName = request.counterName,
        userId = user_id,
        countUpValue = request.countUpValue,
        maxValue = request.maxValue,
    })
    return not counted.isError
end

-- GS2 runs the rewards when the player opens the message, with #{userId} as that player. A Lua table without entries
-- cannot tell an array from an object, so a message without rewards leaves the field out.
local function send(side, user_id)
    local request = side.message
    local rewards = nil
    if #side.rewards > 0 then
        rewards = side.rewards
    end
    local sent = gs2('inbox').send_message_by_user_id({
        namespaceName = request.namespaceName,
        userId = user_id,
        metadata = request.metadata,
        readAcquireActions = rewards,
        expiresTimeSpan = request.expiresTimeSpan,
    })
    return not sent.isError
end

local function settle()
    local me = args.userId
    if not is_user_id(me) then
        return 'noPlayer'
    end
    local referrers = referrers_of(me)
    if referrers == nil then
        return 'unread'
    end
    if #referrers == 0 then
        return 'notReferred'
    end
    -- The code entry refuses a second code; two records come only from entries that slipped past its mutex.
    if #referrers > 1 then
        return 'referredTwice'
    end
    local referrer = referrers[1]

    local referee_side, referee_reason = side_of(REFEREE_RATE)
    if referee_side == nil then
        return referee_reason
    end
    local settled = at_limit(referee_side, me)
    if settled == nil then
        return 'unread'
    end
    if settled then
        return 'settled'
    end
    -- Two players entering each other's code at once both pass the code entry; neither settles.
    local mutual = referred_by(referrer, me)
    if mutual == nil then
        return 'unread'
    end
    if mutual then
        return 'mutual'
    end
    local referrer_side, referrer_reason = side_of(REFERRER_RATE)
    if referrer_side == nil then
        return referrer_reason
    end

    -- First write: GS2 refuses it when the player settled since the read, and nothing is written then.
    if not count_up(referee_side, me) then
        return 'refereeNotCounted'
    end
    -- GS2 refuses this when the referrer is at the limit, which the referrer's own client can reach by counting up its
    -- counter. Only the referrer goes without: the player is paid all the same.
    local referrer_counted = count_up(referrer_side, referrer)
    local referee_sent = send(referee_side, me)
    if not referrer_counted then
        if referee_sent then
            return 'referrerNotCounted'
        end
        return 'notSent'
    end
    -- Only for the game to show: the counters above decide the limit and the payment, so a pair GS2 refuses to record
    -- changes neither. GS2 notifies the target, the referrer, when the transaction commits.
    gs2('friend').add_friend_by_user_id({ namespaceName = NAMESPACE, userId = me, targetUserId = referrer })
    local referrer_sent = send(referrer_side, referrer)
    if referee_sent and referrer_sent then
        return 'paid'
    end
    return 'notSent'
end

result = { outcome = settle() }
