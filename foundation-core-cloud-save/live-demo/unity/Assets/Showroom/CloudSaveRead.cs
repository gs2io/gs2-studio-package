#nullable enable

namespace GS2Studio.Showroom.Demo
{
    /// <summary>What saved bytes turned out to be.</summary>
    public enum CloudSaveRead
    {
        /// <summary>Settings of the version this page writes.</summary>
        Settings,

        /// <summary>Not settings of any version this page knows, so the page may save over them.</summary>
        Unreadable,

        /// <summary>Settings of a newer version, which only a newer game can read; the page must not save over them.</summary>
        Newer,
    }
}
