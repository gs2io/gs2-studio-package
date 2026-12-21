#nullable enable

namespace GS2Studio.Showroom.Demo
{
    /// <summary>What this visit knows of the copy on GS2, which decides whether the page may save over it.</summary>
    public enum CloudSaveCopyState
    {
        /// <summary>No load since the page opened or since Forget: the page must load before it saves.</summary>
        NotLoaded,

        /// <summary>The last load found no data under the name.</summary>
        NothingSaved,

        /// <summary>The last load read data that is not settings this page can read.</summary>
        Unreadable,

        /// <summary>The last load read settings of a newer version; saving would erase them.</summary>
        Newer,

        /// <summary>The last load failed, so what GS2 holds is unknown.</summary>
        LoadFailed,

        /// <summary>The page's settings were last loaded from or saved to GS2.</summary>
        Synced,

        /// <summary>The last save failed, so GS2 holds either these settings or its earlier copy.</summary>
        SaveFailed,
    }
}
