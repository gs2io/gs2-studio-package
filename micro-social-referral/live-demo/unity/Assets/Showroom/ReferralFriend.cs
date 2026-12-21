#nullable enable

using System;
using System.Threading.Tasks;

using Gs2.Unity.Core;
using Gs2.Unity.Util;

namespace GS2Studio.Showroom.Demo
{
    /// <summary>
    /// A second player the page signs up and signs in beside the visitor: a new GS2 account in the namespace the
    /// visitor signed in to, which is where the package's code entry looks referrers up. The page presses for it.
    /// It lives for this visit only; nothing keeps its password.
    /// </summary>
    public sealed class ReferralFriend
    {
        private ReferralFriend(IGameSession session)
        {
            Session = session;
        }

        public IGameSession Session { get; }

        /// <summary>The friend's GS2 user ID, which is also their referral code.</summary>
        public string UserId => Session.UserId;

        public static async Task<ReferralFriend> SignUpAsync(Gs2Domain gs2, string accountNamespace)
        {
            if (string.IsNullOrEmpty(accountNamespace)) throw new ArgumentException("No account namespace to sign up in.", nameof(accountNamespace));
            // The same two steps as the showroom's own sign-in (Gs2AutoLoginAction): create an account, then sign in to it.
            var created = await gs2.Account.Namespace(accountNamespace).CreateAsync();
            var account = await created.ModelAsync();
            var session = await gs2.LoginAsync(new ReferralFriendAuthenticator(accountNamespace), account.UserId, account.Password);
            return new ReferralFriend(session);
        }
    }
}
