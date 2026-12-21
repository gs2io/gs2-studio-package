#nullable enable

using System;
using System.Text;

using UnityEngine;

namespace GS2Studio.Showroom.Demo
{
    /// <summary>The settings the demo saves, as JSON; the field names are the JSON keys.</summary>
    [Serializable]
    public sealed class CloudSaveSettings
    {
        public const int CurrentVersion = 1;
        public const int MaxVolume = 10;
        public const int MaxNameLength = 16;

        // Zero unless the JSON names a version, so data written without one is not read as this version.
        public int version;
        public string displayName = "";
        public int musicVolume;
        public bool showHints;

        public static CloudSaveSettings Defaults() => new CloudSaveSettings
        {
            version = CurrentVersion,
            displayName = "Player",
            musicVolume = 7,
            showHints = true,
        };

        public string ToJson() => JsonUtility.ToJson(this);

        public byte[] ToBytes() => Encoding.UTF8.GetBytes(ToJson());

        public string Summary() => $"name {displayName}, music volume {musicVolume}/{MaxVolume}, hints {(showHints ? "on" : "off")}";

        /// <summary>
        /// Read saved bytes as settings of this version. A newer version is left unread, so that this page neither breaks on
        /// it nor saves over what a newer game wrote; <paramref name="version"/> then names it. Anything else that is not
        /// settings of this version is unreadable.
        /// </summary>
        public static CloudSaveRead Read(byte[] bytes, out CloudSaveSettings settings, out int version)
        {
            settings = Defaults();
            version = 0;
            CloudSaveSettings? read;
            try
            {
                read = JsonUtility.FromJson<CloudSaveSettings>(Encoding.UTF8.GetString(bytes));
            }
            catch (ArgumentException)
            {
                read = null;
            }
            if (read == null) return CloudSaveRead.Unreadable;
            version = read.version;
            if (read.version > CurrentVersion) return CloudSaveRead.Newer;
            if (read.version != CurrentVersion) return CloudSaveRead.Unreadable;
            settings = read.Clamped();
            return CloudSaveRead.Settings;
        }

        // A modified client can write anything here, so keep loaded values within what the page offers.
        private CloudSaveSettings Clamped()
        {
            var name = (displayName ?? "").Trim();
            return new CloudSaveSettings
            {
                version = version,
                displayName = name.Length > MaxNameLength ? name.Substring(0, MaxNameLength) : name,
                musicVolume = Mathf.Clamp(musicVolume, 0, MaxVolume),
                showHints = showHints,
            };
        }
    }
}
