#nullable enable

using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

using UnityEngine;

using Gs2.Core.Exception;
using Gs2.Gs2Experience;
using Gs2.Gs2Experience.Request;
using Gs2.Gs2Inbox;
using Gs2.Gs2Inbox.Model;
using Gs2.Gs2Inbox.Request;
using Gs2.Gs2Limit;
using Gs2.Gs2Limit.Request;
using Gs2.Unity.Core;
using Gs2.Unity.Gs2Exchange.Model;
using Gs2.Unity.Util;
using Gs2.Util.LitJson;

using GS2Studio.Generated.Referral;
using GS2Studio.Generated.ReferralLimit;
using GS2Studio.Generated.Tutorial;

namespace GS2Studio.Showroom.Demo
{
    /// <summary>
    /// What the referral demo sends and reads. A player's referral state has no row in micro-social-referral, so the page
    /// reads GS2-Experience and GS2-Limit by the names its usage notes give, as they tell a game to.
    /// </summary>
    public static class ReferralDemo
    {
        /// <summary>The package's GS2-Experience and GS2-Limit namespaces.</summary>
        private const string ReferralNamespace = "Referral";

        /// <summary>One status per referrer of a player, its propertyId the referrer's user ID and its experience 1.</summary>
        private const string ReferredBy = "referredBy";

        private const string LimitName = "referral";

        /// <summary>The referred player's counter: 1 once they settled.</summary>
        public const string SettledCounter = "settled";

        /// <summary>The referrer's counter: how many of their referrals settled.</summary>
        public const string ReferralsCounter = "referrals";

        /// <summary>
        /// The package's reward namespace and the referrer's rate model, whose count up holds maxReferrals as its maxValue.
        /// The generated Referral binder does not read maxReferrals back.
        /// </summary>
        private const string RewardNamespace = "ReferralReward";

        private const string ReferrerRate = "referrer";

        private const string CountUpAction = "Gs2Limit:CountUpByUserId";

        /// <summary>foundation-liveops-inbox's GS2-Inbox namespace, which the generated inbox rows read too.</summary>
        private const string InboxNamespace = "Inbox";

        /// <summary>The exchange config entry the package's code entry reads the code from.</summary>
        private const string CodeKey = "referrer";

        /// <summary>The component of every refusal the package's code entry script gives.</summary>
        private const string CodeCheck = "exchangeTriggerScript";

        /// <summary>The friend the page signed in this visit, shared by both panels; null until one signs up.</summary>
        public static ReferralFriend? Friend { get; private set; }

        /// <summary>A press changed what GS2 holds for the visitor or the friend.</summary>
        public static event Action? Changed;

        public static void ReplaceFriend(ReferralFriend friend)
        {
            Friend = friend ?? throw new ArgumentNullException(nameof(friend));
            NotifyChanged();
        }

        public static void NotifyChanged() => Changed?.Invoke();

        /// <summary>
        /// The package's code entry refuses a code with BadRequest from its GS2-Script, without a code that says which
        /// check refused it (exchange.exchange.exchangeTriggerScript.error.deny is GS2's message, not an error code).
        /// </summary>
        public static bool IsRefusedCode(Gs2Exception error) =>
            error is BadRequestException && ShowroomRefusal.IsComponent(error, CodeCheck);

        /// <summary>Sends a referral code with the Referral row's generated Enter, as the package's usage notes show a game doing.</summary>
        public static async Task EnterAsync(Gs2Domain gs2, IGameSession player, string code)
        {
            using var binder = await DefaultReferralBinderFactory.Instance.CreateAsync(new ReferralId("referral"), gs2, player);
            await binder.Enter(new[] { new EzConfig { Key = CodeKey, Value = code } });
        }

        /// <summary>The demo's milestone: its exchange runs the package's SettleReferral in the same transaction.</summary>
        public static async Task ClearTutorialAsync(Gs2Domain gs2, IGameSession player)
        {
            using var binder = await DefaultTutorialBinderFactory.Instance.CreateAsync(new TutorialId("tutorial"), gs2, player);
            await binder.Clear();
        }

        /// <summary>The friend sends a code, signing in again when their token expired (see <see cref="AsFriend{T}"/>).</summary>
        public static Task FriendEntersAsync(Gs2Domain gs2, ReferralFriend friend, string code) =>
            AsFriend(friend, async _ =>
            {
                await EnterAsync(gs2, friend.Session, code);
                return true;
            });

        /// <summary>The friend clears the tutorial, signing in again when their token expired (see <see cref="AsFriend{T}"/>).</summary>
        public static Task FriendClearsTutorialAsync(Gs2Domain gs2, ReferralFriend friend) =>
            AsFriend(friend, async _ =>
            {
                await ClearTutorialAsync(gs2, friend.Session);
                return true;
            });

        /// <summary>Demo only: deletes the player's own referrals counter.</summary>
        public static async Task StartOverAsync(Gs2Domain gs2, IGameSession player)
        {
            using var binder = await DefaultReferralLimitBinderFactory.Instance.CreateAsync(new ReferralLimitId("referrallimit"), gs2, player);
            await binder.StartOver();
        }

        /// <summary>
        /// The visitor's count, read as the package's usage notes tell a game to: the count changes inside another player's
        /// transaction, which the SDK's cache does not know of, so the counter alone is invalidated before the read.
        /// </summary>
        public static async Task<int> VisitorCountAsync(Gs2Domain gs2, IGameSession visitor)
        {
            var counter = gs2.Limit.Namespace(ReferralNamespace).Me(visitor).Counter(LimitName, ReferralsCounter);
            counter.Invalidate();
            try
            {
                return (await counter.ModelAsync())?.Count ?? 0;
            }
            catch (NotFoundException)
            {
                return 0;
            }
        }

        /// <summary>The overlay's maxReferrals, as GS2 holds it; null when the rate model has no count up to read it from.</summary>
        public static async Task<int?> MaxReferralsAsync(Gs2Domain gs2)
        {
            var rate = await gs2.Exchange.Namespace(RewardNamespace).RateModel(ReferrerRate).ModelAsync();
            var countUp = rate?.ConsumeActions?.FirstOrDefault(action => action.Action == CountUpAction);
            if (countUp == null || string.IsNullOrEmpty(countUp.Request)) return null;
            var request = JsonMapper.ToObject(countUp.Request);
            if (request == null || !request.IsObject || !request.Keys.Contains("maxValue") || request["maxValue"] == null) return null;
            return int.TryParse(request["maxValue"].ToString(), out var maxReferrals) ? maxReferrals : (int?)null;
        }

        public static Task<int> FriendSettledAsync(Gs2Domain gs2, ReferralFriend friend) =>
            AsFriend(friend, async token =>
            {
                var read = await new Gs2LimitRestClient(gs2.Super.RestSession).GetCounterAsync(
                    new GetCounterRequest()
                        .WithNamespaceName(ReferralNamespace)
                        .WithLimitName(LimitName)
                        .WithCounterName(SettledCounter)
                        .WithAccessToken(token));
                return read.Item?.Count ?? 0;
            });

        /// <summary>
        /// The user IDs of the players who referred the friend. A status of experience 0 is no referral: any client can
        /// make those for itself. The friend is new, so one page holds every status.
        /// </summary>
        public static Task<IReadOnlyList<string>> FriendReferrersAsync(Gs2Domain gs2, ReferralFriend friend) =>
            AsFriend<IReadOnlyList<string>>(friend, async token =>
            {
                var read = await new Gs2ExperienceRestClient(gs2.Super.RestSession).DescribeStatusesAsync(
                    new DescribeStatusesRequest()
                        .WithNamespaceName(ReferralNamespace)
                        .WithExperienceName(ReferredBy)
                        .WithLimit(1000)
                        .WithAccessToken(token));
                return (read.Items ?? Array.Empty<Gs2.Gs2Experience.Model.Status>())
                    .Where(status => (status.ExperienceValue ?? 0) >= 1)
                    .Select(status => status.PropertyId)
                    .ToList();
            });

        public static Task<IReadOnlyList<Message>> FriendInboxAsync(Gs2Domain gs2, ReferralFriend friend) =>
            AsFriend<IReadOnlyList<Message>>(friend, async token =>
            {
                var read = await new Gs2InboxRestClient(gs2.Super.RestSession).DescribeMessagesAsync(
                    new DescribeMessagesRequest()
                        .WithNamespaceName(InboxNamespace)
                        .WithLimit(100)
                        .WithAccessToken(token));
                return read.Items ?? Array.Empty<Message>();
            });

        /// <summary>
        /// The friend gets no notifications and has no generated rows, so the page reads their state from GS2 with their
        /// access token. Their authenticator never asks to sign in again, so an expired token comes back as Unauthorized:
        /// the session signs in again, and the call is sent once more. GS2 refuses an unauthorized call before it runs
        /// anything, so sending a write again does not repeat it.
        /// </summary>
        private static async Task<T> AsFriend<T>(ReferralFriend friend, Func<string, Task<T>> read)
        {
            try
            {
                return await read(friend.Session.AccessToken.Token);
            }
            catch (UnauthorizedException)
            {
                await friend.Session.RefreshAsync();
                return await read(friend.Session.AccessToken.Token);
            }
        }

        // Static state otherwise survives entering Play Mode with domain reload disabled.
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        private static void ResetOnPlay()
        {
            Friend = null;
            Changed = null;
        }
    }
}
