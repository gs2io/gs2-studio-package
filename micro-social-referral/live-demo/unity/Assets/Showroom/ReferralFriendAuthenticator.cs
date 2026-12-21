#nullable enable

using Cysharp.Threading.Tasks;

using Gs2.Core.Domain;
using Gs2.Core.Util;
using Gs2.Gs2Account;
using Gs2.Gs2Account.Request;
using Gs2.Gs2Auth;
using Gs2.Gs2Auth.Model;
using Gs2.Gs2Auth.Request;
using Gs2.Unity.Util;

namespace GS2Studio.Showroom.Demo
{
    /// <summary>
    /// Signs the page's second player in with the same GS2-Account sign-in as Gs2AccountAuthenticator, without binding
    /// the GS2-Gateway socket. The page has one socket, bound to the visitor; Gs2AccountAuthenticator binds it to the
    /// player it signs in (a null GatewaySetting becomes the default gateway), which would move the visitor's
    /// notifications to the friend. The friend therefore gets no notifications, and the page reads the friend's state
    /// from GS2 when it shows it.
    /// </summary>
    public sealed class ReferralFriendAuthenticator : IAuthenticator
    {
        private readonly AccountSetting _accountSetting;

        public ReferralFriendAuthenticator(string accountNamespaceName)
        {
            _accountSetting = new AccountSetting { accountNamespaceName = accountNamespaceName };
        }

        public bool NeedReAuthentication => false;

        public async UniTask<AccessToken> AuthenticationAsync(Gs2Connection connection, string userId, string password)
        {
            if (connection.IsDisconnected()) await connection.ConnectAsync();

            var signed = await new Gs2AccountRestClient(connection.RestSession).AuthenticationAsync(
                new AuthenticationRequest()
                    .WithNamespaceName(_accountSetting.accountNamespaceName)
                    .WithUserId(userId)
                    .WithPassword(password)
                    .WithKeyId(_accountSetting.keyId));
            if (string.IsNullOrEmpty(signed.Body) || string.IsNullOrEmpty(signed.Signature))
            {
                throw new AccountAuthenticationRefusedException(signed.Item, signed.BanStatuses);
            }

            var login = await new Gs2AuthRestClient(connection.RestSession).LoginBySignatureAsync(
                new LoginBySignatureRequest()
                    .WithKeyId(_accountSetting.keyId)
                    .WithBody(signed.Body)
                    .WithSignature(signed.Signature));
            return new AccessToken()
                .WithToken(login.Token)
                .WithUserId(login.UserId)
                .WithExpire(login.Expire);
        }

        public Gs2Future<AccessToken> AuthenticationFuture(Gs2Connection connection, string userId, string password) =>
            AuthenticationAsync(connection, userId, password).ToGs2Future();
    }
}
