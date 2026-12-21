#nullable enable

using System;
using System.Collections.Generic;

using UnityEngine;
using UnityEngine.UI;

using Gs2.Core.Exception;

using GS2Studio.Generated.CloudSaveData;

namespace GS2Studio.Showroom.Demo
{
    [AddComponentMenu("GS2 Studio/Showroom/Cloud Save Settings")]
    public sealed class CloudSaveSettingsPanel : MonoBehaviour
    {
        private static readonly Color RowColor = new Color(0.16f, 0.15f, 0.22f, 1f);
        private static readonly Color LightText = new Color(0.922f, 0.91f, 0.949f, 1f);
        private static readonly Color MutedText = new Color(0.643f, 0.616f, 0.729f, 1f);

        [SerializeField] private RectTransform? _panel;
        [SerializeField] private Button? _buttonTemplate;
        [SerializeField] private Font? _font;

        private InputField? _nameField;
        private Text? _volumeText;
        private Text? _hintsText;
        private Text? _hintsPress;
        private Text? _localText;

        private CloudSaveSettings _settings = CloudSaveSettings.Defaults();

        private CloudSaveCopyState _copy = CloudSaveCopyState.NotLoaded;

        /// <summary>The settings as last saved or loaded, while <see cref="_copy"/> is Synced.</summary>
        private string? _synced;

        /// <summary>The version of the newer settings on GS2, while <see cref="_copy"/> is Newer.</summary>
        private int _newerVersion;

        /// <summary>Forget, rather than the page opening, left the page not loaded.</summary>
        private bool _forgotten;

        private bool _keyed;

        /// <summary>
        /// A save may replace the copy on GS2 only after a load read it, found none or found data no version can read, or after
        /// a save: never before a load, after a failed load, or over data a newer game wrote.
        /// </summary>
        private bool MaySave => _copy is CloudSaveCopyState.NothingSaved or CloudSaveCopyState.Unreadable
            or CloudSaveCopyState.Synced or CloudSaveCopyState.SaveFailed;

        private void OnEnable()
        {
            if (_panel == null || _buttonTemplate == null || _font == null)
            {
                ShowroomLog.Say("The settings panel was baked without its region, button or font.");
                return;
            }
            if (_nameField == null) Build();
            ShowSettings();
            KeyStateRows();
        }

        /// <summary>
        /// The generated handler reads the data by its GS2 name, which a script gives with SetSdkKeys: the row id alone does not
        /// prove the name of a player's data. Its rows then follow the SDK's cache, which every save and load below refreshes.
        /// </summary>
        private void KeyStateRows()
        {
            if (_keyed) return;
            var handler = GetComponentInParent<CloudSaveDataHandler>();
            if (handler == null)
            {
                ShowroomLog.Say($"The settings panel found no {nameof(CloudSaveDataHandler)} above it, so the state of \"{CloudSaveDemo.DataName}\" is not shown.");
                return;
            }
            handler.SetSdkKeys(CloudSaveDemo.DataName);
            _keyed = true;
        }

        private void Build()
        {
            var panel = _panel!;
            Caption(panel,
                "These settings live on this page until you save them. Save uploads them to GS2-Datastore as the data " +
                $"\"{CloudSaveDemo.DataName}\"; Load downloads that data and puts the values back.", 14, MutedText);

            var nameRow = Row(panel, "Display name");
            _nameField = Field(nameRow, "DisplayName", "Type a name", CloudSaveSettings.MaxNameLength);
            _nameField.onValueChanged.AddListener(value =>
            {
                _settings.displayName = value;
                ShowLocalState();
            });

            var volumeRow = Row(panel, "Music volume");
            _volumeText = Value(volumeRow);
            Press(volumeRow, "Quieter", () => ChangeVolume(-1), compact: true);
            Press(volumeRow, "Louder", () => ChangeVolume(1), compact: true);

            var hintsRow = Row(panel, "Hints");
            _hintsText = Value(hintsRow);
            _hintsPress = Press(hintsRow, "Turn off", ToggleHints, compact: true);

            _localText = Caption(panel, "", 14, LightText);

            Press(panel, "Save to GS2", Save);
            Press(panel, "Load from GS2", Load);
            Press(panel, "Forget the local copy", Forget);

            Caption(panel,
                "Load before any save says \"no data\": GS2 answers NotFound, which means nothing is saved under that name, not an " +
                "error. The page saves only after a load in this visit read the data or found none. A load that failed says nothing " +
                "about what GS2 holds, and saving then could replace your copy with this page's values. The data carries version " +
                $"{CloudSaveSettings.CurrentVersion}: data of a newer version is left unread and never saved over, and data no " +
                "version can read counts as no data.", 13, MutedText);
            Caption(panel,
                "Forget the local copy puts the values back to their defaults without touching GS2, as a new device would start: " +
                "load to get your copy back before saving again.", 13, MutedText);
            Caption(panel,
                "Keep only what a player gains nothing by rewriting here: the game uploads this data from the device and GS2 keeps " +
                "whatever bytes it receives, so a modified client can rewrite it. Items, coins and levels belong in services that " +
                "check every change on the server.", 13, MutedText);
            Caption(panel,
                $"Below, the generated {nameof(CloudSaveDataHandler)} shows what the SDK holds of \"{CloudSaveDemo.DataName}\": its " +
                "state, not its contents. The rows stay empty until this visit saves, loads or lists the data. The list at the " +
                "bottom reads GS2 as the page opens and shows every name GS2 keeps for you, whatever its state: a save that has " +
                "not finished shows UPLOADING, and deleted data DELETED. Times are UTC.", 13, MutedText);
        }

        private void ChangeVolume(int step)
        {
            _settings.musicVolume = Mathf.Clamp(_settings.musicVolume + step, 0, CloudSaveSettings.MaxVolume);
            ShowSettings();
        }

        private void ToggleHints()
        {
            _settings.showHints = !_settings.showHints;
            ShowSettings();
        }

        private void Save()
        {
            // A load still answering decides whether saving is allowed, so wait for it rather than judge on the state before it.
            if (ShowroomPress.Busy)
            {
                ShowroomLog.Say("One moment: the last press is still going.");
                return;
            }
            if (!MaySave)
            {
                ShowroomLog.Say(SaveRefusal());
                return;
            }
            var json = _settings.ToJson();
            var bytes = _settings.ToBytes();
            var summary = _settings.Summary();
            ShowroomPress.Run(new ShowroomPressOptions
            {
                Name = $"{nameof(CloudSaveSettingsPanel)} save",
                Owner = this,
            }, async (gs2, session) =>
            {
                try
                {
                    // updateIfExists replaces the data saved under this name; without it, a second save would be refused.
                    var saved = await CloudSaveDemo.Me(gs2, session).UploadAsync(
                        CloudSaveDemo.Scope, new List<string>(), bytes, CloudSaveDemo.DataName, true);
                    Became(CloudSaveCopyState.Synced, json);
                    return $"Saved to GS2 as \"{CloudSaveDemo.DataName}\": {summary} (generation {saved.Generation}).";
                }
                catch (Exception error)
                {
                    return SaveFailed(error);
                }
            });
        }

        private void Load()
        {
            ShowroomPress.Run(new ShowroomPressOptions
            {
                Name = $"{nameof(CloudSaveSettingsPanel)} load",
                Owner = this,
            }, async (gs2, session) =>
            {
                byte[] bytes;
                try
                {
                    bytes = await CloudSaveDemo.Me(gs2, session).DataObject(CloudSaveDemo.DataName).DownloadOwnAsync();
                }
                catch (NotFoundException)
                {
                    Became(CloudSaveCopyState.NothingSaved);
                    return $"No data: nothing is saved under \"{CloudSaveDemo.DataName}\" yet. GS2 answered NotFound, which is not an " +
                           "error; the page keeps its values, and Save uploads them.";
                }
                catch (Exception error)
                {
                    return LoadFailed(error);
                }
                switch (CloudSaveSettings.Read(bytes, out var loaded, out var version))
                {
                    case CloudSaveRead.Newer:
                        _newerVersion = version;
                        Became(CloudSaveCopyState.Newer);
                        return $"Not loaded: the data on GS2 is version {version} of the settings, newer than this page's version " +
                               $"{CloudSaveSettings.CurrentVersion}. The page keeps its values and will not save over that data.";
                    case CloudSaveRead.Unreadable:
                        Became(CloudSaveCopyState.Unreadable);
                        return "No data: the data on GS2 is not settings any version of this page can read. The page keeps its " +
                               "values, and Save replaces that data.";
                    default:
                        _settings = loaded;
                        Became(CloudSaveCopyState.Synced, _settings.ToJson());
                        ShowSettings();
                        return $"Loaded from GS2: {_settings.Summary()}.";
                }
            });
        }

        // The storage requests fail with UniTask's exceptions, not GS2's, so the page's press runner cannot explain them: every
        // failure of a save or a load is explained here.
        private string SaveFailed(Exception error)
        {
            Debug.LogWarning($"[showroom] {nameof(CloudSaveSettingsPanel)} save failed: {error}");
            Became(CloudSaveCopyState.SaveFailed);
            return $"The save failed ({ShowroomErrors.Describe(error)}), so it is not known whether GS2 holds these values or its " +
                   "earlier copy: the answer can be lost after GS2 kept the data. Load to see what GS2 holds, or save again.";
        }

        private string LoadFailed(Exception error)
        {
            Debug.LogWarning($"[showroom] {nameof(CloudSaveSettingsPanel)} load failed: {error}");
            Became(CloudSaveCopyState.LoadFailed);
            return $"Load failed ({ShowroomErrors.Describe(error)}). That says nothing about what GS2 holds, so the page will not " +
                   "save until a load reads the data or finds none.";
        }

        private void Became(CloudSaveCopyState copy, string? synced = null)
        {
            _copy = copy;
            _synced = synced;
            _forgotten = false;
            ShowLocalState();
        }

        private string SaveRefusal() => _copy switch
        {
            CloudSaveCopyState.LoadFailed =>
                "Not saved: the last load failed, so the page does not know what GS2 holds and will not save over it. Load again first.",
            CloudSaveCopyState.Newer =>
                $"Not saved: GS2 holds version {_newerVersion} of the settings, newer than this page, and saving would erase what a " +
                "newer game wrote.",
            _ when _forgotten =>
                "Not saved: after Forget the page is like a new device and loads before it saves, so its defaults never replace " +
                "your copy on GS2.",
            _ => "Not saved: load first. The page saves only after a load in this visit read the data or found none, so a save " +
                 "never replaces a copy it could not read.",
        };

        private void Forget()
        {
            if (ShowroomPress.Busy)
            {
                ShowroomLog.Say("One moment: the last press is still going.");
                return;
            }
            _settings = CloudSaveSettings.Defaults();
            Became(CloudSaveCopyState.NotLoaded);
            _forgotten = true;
            ShowSettings();
            ShowroomLog.Say(
                "Forgot the local copy: the page is back to its defaults, as on a new device. GS2 was not touched: Load brings " +
                "back what it holds, and until then the page will not save.");
        }

        private void ShowSettings()
        {
            if (_nameField != null) _nameField.SetTextWithoutNotify(_settings.displayName);
            if (_volumeText != null) _volumeText.text = $"{_settings.musicVolume} / {CloudSaveSettings.MaxVolume}";
            if (_hintsText != null) _hintsText.text = _settings.showHints ? "On" : "Off";
            if (_hintsPress != null) _hintsPress.text = _settings.showHints ? "Turn off" : "Turn on";
            ShowLocalState();
        }

        private void ShowLocalState()
        {
            if (_localText == null) return;
            _localText.text = _copy switch
            {
                CloudSaveCopyState.NotLoaded when _forgotten => "Back to the defaults by Forget; not loaded from GS2 since.",
                CloudSaveCopyState.NotLoaded => "Not loaded from GS2 in this visit.",
                CloudSaveCopyState.NothingSaved => "No data on GS2 yet: these values are on this page only.",
                CloudSaveCopyState.Unreadable => "GS2 holds data this page cannot read: these values are on this page only.",
                CloudSaveCopyState.Newer => $"GS2 holds newer settings (version {_newerVersion}); this page will not save over them.",
                CloudSaveCopyState.LoadFailed => "The last load failed: what GS2 holds is unknown.",
                CloudSaveCopyState.SaveFailed => "The last save failed: GS2 holds either that save or its earlier copy.",
                _ when _synced == _settings.ToJson() => "Same as the copy on GS2 at the last save or load.",
                _ => "Changed on this page since the last save or load.",
            };
        }

        private RectTransform Row(RectTransform parent, string caption)
        {
            var row = Child("Row", parent);
            var layout = row.gameObject.AddComponent<HorizontalLayoutGroup>();
            layout.spacing = 16;
            layout.childAlignment = TextAnchor.MiddleLeft;
            layout.childControlWidth = true;
            layout.childControlHeight = true;
            layout.childForceExpandWidth = false;
            layout.childForceExpandHeight = false;
            row.gameObject.AddComponent<LayoutElement>().minHeight = 48;
            var label = Label(row, caption, MutedText);
            label.gameObject.AddComponent<LayoutElement>().flexibleWidth = 1;
            return row;
        }

        private Text Value(RectTransform row)
        {
            var value = Label(row, "", LightText);
            value.gameObject.AddComponent<LayoutElement>().flexibleWidth = 1;
            return value;
        }

        private Text Label(RectTransform parent, string text, Color color)
        {
            var child = Child("Label", parent);
            var label = child.gameObject.AddComponent<Text>();
            label.font = _font;
            label.fontSize = 17;
            label.color = color;
            label.alignment = TextAnchor.MiddleLeft;
            label.supportRichText = false;
            label.text = text;
            return label;
        }

        private InputField Field(RectTransform parent, string name, string placeholderText, int limit)
        {
            var field = Child(name, parent);
            field.gameObject.AddComponent<Image>().color = RowColor;
            var layout = field.gameObject.AddComponent<LayoutElement>();
            layout.minHeight = 44;
            layout.flexibleWidth = 2;
            var placeholder = FieldText(field, "Placeholder", placeholderText, MutedText);
            placeholder.fontStyle = FontStyle.Italic;
            var text = FieldText(field, "Text", "", LightText);
            var input = field.gameObject.AddComponent<InputField>();
            input.textComponent = text;
            input.placeholder = placeholder;
            input.lineType = InputField.LineType.SingleLine;
            input.characterLimit = limit;
            return input;
        }

        private Text FieldText(RectTransform field, string name, string text, Color color)
        {
            var child = Child(name, field);
            child.anchorMin = Vector2.zero;
            child.anchorMax = Vector2.one;
            child.offsetMin = new Vector2(16, 6);
            child.offsetMax = new Vector2(-16, -6);
            var label = child.gameObject.AddComponent<Text>();
            label.font = _font;
            label.fontSize = 20;
            label.color = color;
            label.alignment = TextAnchor.MiddleLeft;
            label.supportRichText = false;
            label.text = text;
            return label;
        }

        /// <summary>A compact press sits beside a row's value; the others take the panel's width.</summary>
        private Text? Press(RectTransform parent, string text, Action onClick, bool compact = false)
        {
            var button = Instantiate(_buttonTemplate!, parent);
            button.name = "Press";
            if (compact)
            {
                var layout = button.GetComponent<LayoutElement>() ?? button.gameObject.AddComponent<LayoutElement>();
                layout.preferredWidth = 120;
                layout.flexibleWidth = 0;
            }
            var label = button.GetComponentInChildren<Text>();
            if (label != null)
            {
                label.supportRichText = false;
                label.text = text;
            }
            button.onClick.RemoveAllListeners();
            button.onClick.AddListener(() => onClick());
            return label;
        }

        private Text Caption(RectTransform parent, string text, int size, Color color)
        {
            var caption = Child("Caption", parent);
            var label = caption.gameObject.AddComponent<Text>();
            label.font = _font;
            label.fontSize = size;
            label.color = color;
            label.supportRichText = false;
            label.text = text;
            caption.gameObject.AddComponent<ContentSizeFitter>().verticalFit = ContentSizeFitter.FitMode.PreferredSize;
            caption.gameObject.AddComponent<LayoutElement>().minHeight = 24;
            return label;
        }

        private static RectTransform Child(string name, RectTransform parent)
        {
            var child = new GameObject(name, typeof(RectTransform)).GetComponent<RectTransform>();
            child.SetParent(parent, false);
            return child;
        }
    }
}
