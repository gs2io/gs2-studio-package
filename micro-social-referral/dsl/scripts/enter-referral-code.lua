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
