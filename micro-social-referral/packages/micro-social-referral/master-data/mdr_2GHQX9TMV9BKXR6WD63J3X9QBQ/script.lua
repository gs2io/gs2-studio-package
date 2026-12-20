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
-- experience 1. No client can raise an experience, but statuses of experience 0 pile up: a client can make any number of
-- its own, and reading another player's status by its key makes one when there is none. So only the player's own records
-- are listed, every page of them, and another player's state is read by its key. What a settlement does for one side is
-- a rate model of the reward namespace, which no client can exchange: count up the side's counter (refused past
-- maxValue), then send the side's message.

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

-- Whether referrer_id referred user_id, or nil when it could not be read. GS2 makes the status with experience 0 when
-- there is none, which counts as not referred.
local function referred_by(user_id, referrer_id)
    local read = gs2('experience').get_status_by_user_id({
        namespaceName = NAMESPACE,
        experienceName = REFERRED_BY,
        userId = user_id,
        propertyId = referrer_id,
    })
    if read.isError then
        return nil
    end
    return (read.result.item.experienceValue or 0) >= 1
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
-- with no count when there is none.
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

-- Exchange script of the code entry exchange. The config entry `referrer` is the referral code: the referrer's user ID,
-- which the exchange records for the player when this permits. It refuses a code of the wrong form, the player's own code,
-- a code of no account, a referrer the player referred, a referrer at the limit, and any code once the player was referred.
-- A read that fails fails the exchange instead, so that the player can try again.

local function unread()
    fail('ServiceUnavailable', 'referral: could not read the referral state')
end

-- Reads both reward rate models, so that a row GS2 would refuse at settlement already fails the first code entry.
local function referrer_side()
    local referee_side, referee_reason = side_of(REFEREE_RATE)
    local side, reason = side_of(REFERRER_RATE)
    if referee_reason == 'unread' or reason == 'unread' then
        unread()
    end
    if referee_side == nil or side == nil then
        fail('BadGateway', 'referral: the Referral row holds a reward GS2 cannot send; see the package usage notes')
    end
    return side
end

local function permitted()
    if args.rateModel.name ~= ENTER_RATE or args.count ~= 1 then
        return false
    end
    local config = args.config
    if type(config) ~= 'table' or #config ~= 1 or config[1].key ~= 'referrer' then
        return false
    end
    local me = args.userId
    local referrer = config[1].value
    if not is_user_id(referrer) or referrer == me then
        return false
    end

    local account = gs2('account').get_account({ namespaceName = ACCOUNT_NAMESPACE, userId = referrer })
    if account.isError then
        if account.statusCode == 404 then
            return false
        end
        unread()
    end
    if account.result.item == nil then
        return false
    end
    -- Before the mutual check, which leaves a status of experience 0 among the referrer's records.
    local full = at_limit(referrer_side(), referrer)
    if full == nil then
        unread()
    end
    if full then
        return false
    end
    local mutual = referred_by(referrer, me)
    if mutual == nil then
        unread()
    end
    if mutual then
        return false
    end

    -- Two entries of the player at once would both read that the player was not referred yet. The exchange records the
    -- referrer only after this script, so the mutex is not released: it lasts ENTER_LOCK_SECONDS.
    local lock = { namespaceName = NAMESPACE, propertyId = ENTER_RATE, userId = me, transactionId = util.uuid().result }
    local locked = gs2('lock').lock_by_user_id({
        namespaceName = lock.namespaceName,
        propertyId = lock.propertyId,
        userId = lock.userId,
        transactionId = lock.transactionId,
        ttl = ENTER_LOCK_SECONDS,
    })
    if locked.isError then
        if locked.statusCode == 409 then
            return false
        end
        unread()
    end
    local mine = referrers_of(me)
    if mine == nil then
        -- Released, so that sending the code again is not refused as a second entry.
        gs2('lock').unlock_by_user_id(lock)
        unread()
    end
    return #mine == 0
end

result = { permit = permitted() }
