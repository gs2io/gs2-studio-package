#nullable enable

using Gs2.Unity.Core;
using Gs2.Unity.Util;

using DatastoreUserDomain = Gs2.Unity.Gs2Datastore.Domain.Model.EzUserGameSessionDomain;

namespace GS2Studio.Showroom.Demo
{
    public static class CloudSaveDemo
    {
        /// <summary>The GS2-Datastore namespace foundation-core-cloud-save deploys.</summary>
        public const string Namespace = "CloudSave";

        /// <summary>The demo DSL's CloudSaveData row: the name the settings are saved under.</summary>
        public const string DataName = "settings";

        /// <summary>A copy of the player's own data is readable by the player alone.</summary>
        public const string Scope = "private";

        public static DatastoreUserDomain Me(Gs2Domain gs2, IGameSession session) => gs2.Datastore.Namespace(Namespace).Me(session);
    }
}
