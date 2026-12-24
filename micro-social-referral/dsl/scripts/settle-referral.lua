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
