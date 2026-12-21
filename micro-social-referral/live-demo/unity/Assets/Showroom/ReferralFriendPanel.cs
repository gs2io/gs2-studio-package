#nullable enable

using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

using UnityEngine;
using UnityEngine.UI;

using Gs2.Core.Exception;
using Gs2.Gs2Inbox.Model;
using Gs2.Unity.Core;
using Gs2.Unity.Util;

using Gs2Bind.Gs2Account;

namespace GS2Studio.Showroom.Demo
{
    /// <summary>
    /// The friend's side of the referral, played by the page: a second player who signs up, enters the visitor's code
    /// and clears the tutorial, and whose referral state and inbox the page reads from GS2 after each press.
    /// </summary>
    [AddComponentMenu("GS2 Studio/Showroom/A Friend Who Joins")]
    public sealed class ReferralFriendPanel : MonoBehaviour
    {
        private static readonly Color LightText = new Color(0.922f, 0.91f, 0.949f, 1f);
        private static readonly Color MutedText = new Color(0.643f, 0.616f, 0.729f, 1f);

        [SerializeField] private RectTransform? _panel;
        [SerializeField] private Button? _buttonTemplate;
        [SerializeField] private Font? _font;

        private ShowroomRegion? _region;
        private ReferralFriend? _shownFriend;
        private string? _visitorId;
        private IReadOnlyList<string>? _referrers;
        private int? _settled;
        private IReadOnlyList<Message>? _messages;
        private string? _readProblem;

        /// <summary>Rejects older read completions so they cannot overwrite a newer read.</summary>
        private int _readGeneration;

        private void OnEnable()
        {
            if (_panel == null || _buttonTemplate == null || _font == null)
            {
                ShowroomLog.Say("The friend panel was baked without its region, button or font.");
                return;
            }
            _region ??= new ShowroomRegion(_panel, _buttonTemplate, _font);
            ReferralDemo.Changed += Read;
            Draw(_shownFriend);
            Read();
        }

        private void OnDisable()
        {
            ReferralDemo.Changed -= Read;
        }

        private async void Read()
        {
            var friend = ReferralDemo.Friend;
            var generation = ++_readGeneration;
            // A reread keeps the last values on screen until it answers; only another friend clears them.
            if (!ReferenceEquals(friend, _shownFriend))
            {
                _shownFriend = friend;
                _referrers = null;
                _settled = null;
                _messages = null;
                _readProblem = null;
                Draw(friend);
            }
            if (friend == null || !ShowroomRuntime.TryGet(out var gs2, out var session)) return;
            _visitorId = session.UserId;
            try
            {
                var referrers = await ReferralDemo.FriendReferrersAsync(gs2, friend);
                var settled = await ReferralDemo.FriendSettledAsync(gs2, friend);
                var messages = await ReferralDemo.FriendInboxAsync(gs2, friend);
                if (this == null || generation != _readGeneration) return;
                _referrers = referrers;
                _settled = settled;
                _messages = messages;
                _readProblem = null;
            }
            catch (Exception error)
            {
                if (this == null || generation != _readGeneration) return;
                Debug.LogWarning($"[showroom] reading your friend's state failed: {error}");
                _readProblem = ShowroomErrors.Describe(error);
            }
            Draw(friend);
        }

        private void Draw(ReferralFriend? friend)
        {
            _region?.Draw(page =>
            {
                page.Caption(
                    "In a game, the friend you invite installs it, signs up and types your code. Here the page plays " +
                    "that friend: A new friend signs up makes a second GS2 account, in the GS2-Account namespace you " +
                    "signed in to, and signs in to it beside you. Your own sign-in stays as it is.", 14, MutedText);
                if (friend == null)
                {
                    page.Caption("No friend yet.", 17, LightText);
                    page.Press("A new friend signs up", SignUp);
                    return;
                }
                page.Caption($"Your friend: {friend.UserId}", 17, LightText);
                page.Caption(ReferredLine(), 17, LightText);
                page.Caption(SettledLine(), 17, LightText);
                page.Press("Your friend enters your code", FriendEntersCode);
                page.Press("Your friend clears the tutorial", FriendClearsTutorial);
                page.Press("A new friend signs up", SignUp);
                page.Caption("Your friend's inbox", 15, MutedText);
                foreach (var line in InboxLines()) page.Caption(line, 15, LightText);
                page.Caption(
                    "Entering your code a second time is refused: a player is referred once. Clearing the tutorial " +
                    "runs the package's SettleReferral in the same transaction: the first clear after the code entry " +
                    "settles, sends each of you a message with coins and counts you up; any other clear gives nothing " +
                    "and still goes through. Your friend's session gets no notifications, so the page reads their " +
                    "state from GS2 after each press.", 13, MutedText);
                page.Caption(
                    "The demo's tutorial clear is an exchange any client can send, and nothing checks that the tutorial " +
                    "was played. A real game must guard its milestone on the server, for example with verify actions " +
                    "that read a state no client can write, or a player could settle at once by sending it.", 13, MutedText);
            });
        }

        private string ReferredLine()
        {
            if (_readProblem != null) return $"Your friend's state could not be read: {_readProblem}";
            if (_referrers == null) return "Referred by: reading...";
            if (_referrers.Count == 0) return "Referred by: nobody yet";
            return "Referred by: " + string.Join(", ", _referrers.Select(referrer => referrer == _visitorId ? "you" : referrer));
        }

        private string SettledLine()
        {
            if (_settled is { } settled) return settled > 0 ? "Settled: yes" : "Settled: not yet";
            return _readProblem == null ? "Settled: reading..." : "Settled: unknown";
        }

        private IEnumerable<string> InboxLines()
        {
            if (_messages == null) return new[] { _readProblem == null ? "Reading..." : "Unknown." };
            if (_messages.Count == 0) return new[] { "Empty." };
            return _messages.Select(message =>
            {
                var actions = (message.ReadAcquireActions ?? Array.Empty<Gs2.Core.Model.AcquireAction>())
                    .Select(action => action.Action)
                    .ToArray();
                return actions.Length == 0
                    ? message.Metadata
                    : $"{message.Metadata} Opening it runs {string.Join(", ", actions)}.";
            });
        }

        private void SignUp()
        {
            ShowroomPress.Run(new ShowroomPressOptions
            {
                Name = "signing up a friend",
                Owner = this,
                // Account creation and sign-in carry the friend's password, which an error message could echo.
                Redact = true,
            }, async (gs2, _) =>
            {
                var login = FindAnyObjectByType<Gs2AutoLoginAction>();
                if (login == null || string.IsNullOrEmpty(login.accountNamespace))
                {
                    return "The scene names no GS2-Account namespace to sign a friend up in.";
                }
                var friend = await ReferralFriend.SignUpAsync(gs2, login.accountNamespace);
                ReferralDemo.ReplaceFriend(friend);
                return $"A new friend signed up: {friend.UserId}. That user ID is also their referral code.";
            });
        }

        private void FriendEntersCode()
        {
            var friend = ReferralDemo.Friend;
            if (friend == null) return;
            ShowroomPress.Run(new ShowroomPressOptions { Name = "your friend's entry of your code", Owner = this }, async (gs2, session) =>
            {
                try
                {
                    await ReferralDemo.FriendEntersAsync(gs2, friend, session.UserId);
                }
                catch (Gs2Exception error) when (ReferralDemo.IsRefusedCode(error))
                {
                    var why = await LikelyRefusal(gs2, session, friend);
                    ReferralDemo.NotifyChanged();
                    return $"GS2 refused your code for your friend (exchange.exchange.exchangeTriggerScript.error.deny). {why}";
                }
                ReferralDemo.NotifyChanged();
                return "GS2 let your code in: your friend is recorded as referred by you, where no client can write. " +
                       "The referral settles when they clear the tutorial.";
            });
        }

        /// <summary>
        /// The check does not say which rule refused a code, so the page reads what GS2 holds and names the rule it points
        /// to. The refusal stands whatever these reads answer.
        /// </summary>
        private static async Task<string> LikelyRefusal(Gs2Domain gs2, IGameSession visitor, ReferralFriend friend)
        {
            try
            {
                var referrers = await ReferralDemo.FriendReferrersAsync(gs2, friend);
                if (referrers.Count > 0) return "Your friend was referred already, and a player is referred once.";
                var count = await ReferralDemo.VisitorCountAsync(gs2, visitor);
                var limit = await ReferralDemo.MaxReferralsAsync(gs2);
                if (limit is { } max && count >= max)
                {
                    return $"{count} of your referrals settled, the limit, so your code is refused until Start over above.";
                }
                return "Of the package's rules, what GS2 holds leaves the entry's lock: within 10 seconds of an entry " +
                       "that passed the checks, another entry of the same player is refused.";
            }
            catch (Exception error)
            {
                Debug.LogWarning($"[showroom] reading why the code was refused failed: {error}");
                return $"The page could not read what GS2 holds to tell which rule refused it: {ShowroomErrors.Describe(error)}";
            }
        }

        private void FriendClearsTutorial()
        {
            var friend = ReferralDemo.Friend;
            if (friend == null) return;
            ShowroomPress.Run(new ShowroomPressOptions { Name = "your friend's tutorial clear", Owner = this }, async (gs2, session) =>
            {
                var referrers = await ReferralDemo.FriendReferrersAsync(gs2, friend);
                var settledBefore = await ReferralDemo.FriendSettledAsync(gs2, friend);
                var countBefore = await ReferralDemo.VisitorCountAsync(gs2, session);
                await ReferralDemo.FriendClearsTutorialAsync(gs2, friend);
                var settledAfter = await ReferralDemo.FriendSettledAsync(gs2, friend);
                var countAfter = await ReferralDemo.VisitorCountAsync(gs2, session);
                ReferralDemo.NotifyChanged();
                if (settledAfter > settledBefore)
                {
                    return countAfter > countBefore
                        ? $"Settled: the clear's transaction sent your friend and you a message with coins, and your count went from {countBefore} to {countAfter}. Open yours in Your inbox below."
                        : "Your friend settled and got their message, and you got nothing: your count was at the limit when it settled.";
                }
                if (settledBefore > 0) return "Cleared again, and nothing settled: your friend settled already. SettleReferral gives nothing and lets the clear go through.";
                if (referrers.Count == 0) return "Cleared, and nothing settled: your friend was not referred. SettleReferral gives nothing and lets the clear go through.";
                return "Cleared, and nothing settled.";
            });
        }
    }
}
