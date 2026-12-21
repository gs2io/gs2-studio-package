// The generated UsageLimitCounterHandler reads its GS2 counter by the name a script gives with SetSdkKeys: GS2 Studio does
// not take a user-data key from the row id. This demo's exchanges count up counters named after the rows
// (Deploy/foundation-economy-limit-demo.yaml counts up counter1 to counter4), so each counter section's handler is given
// its own row id as that name.
#nullable enable

using System.Reflection;

using UnityEngine;

using GS2Studio.Generated.UsageLimitCounter;

namespace GS2Studio.Showroom.Demo
{
    public static class UsageLimitCounterKeys
    {
        /// <summary>The page bakes each counter section's id into this generated field, so the name has one source.</summary>
        private static readonly FieldInfo? IdField =
            typeof(UsageLimitCounterHandler).GetField("_id", BindingFlags.Instance | BindingFlags.NonPublic);

        // Runs after every Awake and before any Start, so a handler's first load already has its counter's name.
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void NameEveryCounter()
        {
            var handlers = Object.FindObjectsByType<UsageLimitCounterHandler>(
                FindObjectsInactive.Include, FindObjectsSortMode.None);
            if (handlers.Length == 0) return;
            if (IdField == null)
            {
                // A wiring failure keeps its whole repair text, which the ordinary console mirror truncates.
                ShowroomLog.SayWhole(
                    "UsageLimitCounterHandler no longer keeps its row id in `_id`, so no counter is given its GS2 name " +
                    "and every counter shows `-`. Re-read UsageLimitCounter.showroom.json for the field its `id` " +
                    "identity key now names.");
                return;
            }
            foreach (var handler in handlers)
            {
                if (IdField.GetValue(handler) is string id && id.Length > 0) handler.SetSdkKeys(id);
            }
        }
    }
}
