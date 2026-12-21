#nullable enable

using System;
using System.Collections;
using System.Linq;

using UnityEngine;
using UnityEngine.UI;

using Gs2.Core.Exception;

namespace GS2Studio.Showroom.Demo
{
    /// <summary>
    /// The visitor's side of the referral: their code, how many of their referrals settled, two codes the package's check
    /// refuses, and the demo's Start over.
    /// </summary>
    [AddComponentMenu("GS2 Studio/Showroom/Your Referral Code")]
    public sealed class ReferralCodePanel : MonoBehaviour
    {
        private static readonly Color LightText = new Color(0.922f, 0.91f, 0.949f, 1f);
        private static readonly Color MutedText = new Color(0.643f, 0.616f, 0.729f, 1f);

        [SerializeField] private RectTransform? _panel;
        [SerializeField] private Button? _buttonTemplate;
        [SerializeField] private Font? _font;

        private ShowroomRegion? _region;
        private Coroutine? _waiting;
        private string? _userId;
        private int? _count;
        private string? _readProblem;
        private int? _limit;
        private string? _limitProblem;

        /// <summary>Rejects older read completions so they cannot overwrite a newer read.</summary>
        private int _readGeneration;

        private void OnEnable()
        {
            if (_panel == null || _buttonTemplate == null || _font == null)
            {
                ShowroomLog.Say("The referral code panel was baked without its region, button or font.");
                return;
            }
            _region ??= new ShowroomRegion(_panel, _buttonTemplate, _font);
            ReferralDemo.Changed += Read;
            Draw();
            _waiting = StartCoroutine(WaitForSignIn());
        }

        private void OnDisable()
        {
            ReferralDemo.Changed -= Read;
            if (_waiting != null) StopCoroutine(_waiting);
            _waiting = null;
        }

        /// <summary>The panel can enable before sign-in finishes, so its first read waits for a session.</summary>
        private IEnumerator WaitForSignIn()
        {
            while (!ShowroomRuntime.TryGet(out _, out _))
            {
                yield return new WaitForSeconds(0.25f);
            }
            _waiting = null;
            Read();
        }

        private async void Read()
        {
            if (!ShowroomRuntime.TryGet(out var gs2, out var session)) return;
            _userId = session.UserId;
            var generation = ++_readGeneration;
            try
            {
                var count = await ReferralDemo.VisitorCountAsync(gs2, session);
                if (this == null || generation != _readGeneration) return;
                _count = count;
                _readProblem = null;
            }
            catch (Exception error)
            {
                if (this == null || generation != _readGeneration) return;
                Debug.LogWarning($"[showroom] reading your referral count failed: {error}");
                _readProblem = ShowroomErrors.Describe(error);
            }
            if (_limit == null)
            {
                try
                {
                    _limit = await ReferralDemo.MaxReferralsAsync(gs2);
                    _limitProblem = _limit == null ? "the reward rate model holds no limit" : null;
                }
                catch (Exception error)
                {
                    Debug.LogWarning($"[showroom] reading the referral limit failed: {error}");
                    _limitProblem = ShowroomErrors.Describe(error);
                }
                if (this == null) return;
            }
            Draw();
        }

        private void Draw()
        {
            _region?.Draw(page => page
                .Caption(_userId == null ? "Your code: signing in..." : $"Your code: {_userId}", 17, LightText)
                .Caption(
                    "Your referral code is your GS2 user ID. In a game, the friend you invite types it in; in the next " +
                    "section, the page plays that friend.", 14, MutedText)
                .Caption(CountLine(), 17, LightText)
                .Caption(
                    "Read from GS2: the package's GS2-Limit counter \"referrals\" of yours, which a settlement counts up " +
                    "inside your friend's transaction. The package has no row for it, so the page reads it as the " +
                    "package's usage notes tell a game to: it invalidates that one counter in the SDK's cache, then reads " +
                    "it. The limit is the maxValue GS2 holds in the package's reward rate model.", 13, MutedText)
                .Press("Enter your own code", EnterOwnCode)
                .Press("Enter your friend's code", EnterFriendsCode)
                .Caption(
                    "Both send the code with the Referral row's generated Enter, as a game sends one, and the package's " +
                    "GS2-Script refuses both: a player's own code, and the code of a friend the player referred. Every " +
                    "refusal answers exchange.exchange.exchangeTriggerScript.error.deny, which does not say which check " +
                    "refused the code.", 13, MutedText)
                .Press("Start over", StartOver)
                .Caption(
                    "Demo only: Start over deletes your \"referrals\" counter, so once you reach the limit your code is " +
                    "let in again. No press of a real game does this; friends who settled stay settled.", 13, MutedText));
        }

        private string CountLine()
        {
            if (_count is { } count)
            {
                var line = $"Friends who settled with your code: {count}";
                if (_limit is { } limit)
                {
                    return count >= limit ? $"{line} of {limit} (the limit: your code is refused now)" : $"{line} of {limit}";
                }
                return _limitProblem == null ? line : $"{line} (the limit could not be read: {_limitProblem})";
            }
            return _readProblem == null ? "Reading your count..." : $"Your count could not be read: {_readProblem}";
        }

        private void EnterOwnCode()
        {
            ShowroomPress.Run(new ShowroomPressOptions { Name = "your own code", Owner = this }, async (gs2, session) =>
            {
                try
                {
                    await ReferralDemo.EnterAsync(gs2, session, session.UserId);
                }
                catch (Gs2Exception error) when (ReferralDemo.IsRefusedCode(error))
                {
                    return "Refused, as it should be: GS2 does not take a player's own code " +
                           "(exchange.exchange.exchangeTriggerScript.error.deny).";
                }
                ReferralDemo.NotifyChanged();
                return "GS2 let your own code in, which the package's check is meant to refuse.";
            });
        }

        private void EnterFriendsCode()
        {
            var friend = ReferralDemo.Friend;
            if (friend == null)
            {
                ShowroomLog.Say("No friend yet: sign one up in the next section first.");
                return;
            }
            ShowroomPress.Run(new ShowroomPressOptions { Name = "your friend's code", Owner = this }, async (gs2, session) =>
            {
                // Without the friend's entry of the visitor's code, GS2 would take this code and record the friend as the
                // visitor's referrer for good, so it is sent only when the check is bound to refuse it.
                var referrers = await ReferralDemo.FriendReferrersAsync(gs2, friend);
                if (!referrers.Contains(session.UserId))
                {
                    return "Not sent: your friend has not entered your code yet, so GS2 would take theirs and record them " +
                           "as your referrer for good, since a player is referred once. Once your friend enters your " +
                           "code, theirs is refused.";
                }
                try
                {
                    await ReferralDemo.EnterAsync(gs2, session, friend.UserId);
                }
                catch (Gs2Exception error) when (ReferralDemo.IsRefusedCode(error))
                {
                    return "Refused, as it should be: you referred this friend, and two players cannot refer each " +
                           "other (exchange.exchange.exchangeTriggerScript.error.deny).";
                }
                ReferralDemo.NotifyChanged();
                return "GS2 let your friend's code in, which the package's check is meant to refuse.";
            });
        }

        private void StartOver()
        {
            ShowroomPress.Run(new ShowroomPressOptions { Name = "Start over", Owner = this }, async (gs2, session) =>
            {
                await ReferralDemo.StartOverAsync(gs2, session);
                ReferralDemo.NotifyChanged();
                return "Started over: your \"referrals\" counter is deleted, so new friends' entries of your code are let in again.";
            });
        }
    }
}
