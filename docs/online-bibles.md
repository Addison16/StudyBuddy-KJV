# Read and compare online Bibles

Tap a verse in the reader and choose **Versions**. Select **NASB 1995**, **NASB 2020**, **LSB**, **NKJV**, **NRSVue** or **NET** to open that passage alongside the KJV. You can also select several verses, switch to **Whole chapter**, or change the second Bible. To read one edition by itself, open the Bible menu at the top of the reader and choose **Online**.

For example, open **2 Chronicles 22:2**, tap **Versions** and choose **LSB**. Switch the edition to **NASB 1995** or **NASB 2020** to check the same verse. Close the panel to return to your place in Study Buddy. Search, studies and AI references continue to use the KJV.

Tap the **ⓘ** beside an edition to see its translators, source texts, purpose, dates and an example. When comparing passages, tap **About** below the online reader for either edition. The histories work offline. Opening one keeps your selection in place and sends no passage request. The links under **Sources** open external websites.

## What opens online

All six options work without a server key. When you pick an edition, your browser opens [Bible Gateway](https://www.biblegateway.com/) in a panel. That site receives the passage reference and edition choices. Study Buddy sends no notes, login credentials or highlights and does not download the page into its Bible library. Bible Gateway controls its own content, footnotes and availability. If the panel is blank or a control does not work, choose **Open at Bible Gateway**.

## Use the Study Buddy reader

The **Read** and **Compare** menus include editions available from a personal file or a chapter service. You can swap sides, highlight whole verses and compare wording. Each verse keeps its number. If the source has a gap, the reader marks that verse as missing. For chapters with incompatible numbering, use the online page.

- **NET** can load one chapter at a time from the [Bible.org service](https://labs.bible.org/api_web_service) without a key. Use the online page for translators’ notes.
- **NASB 1995, NASB 2020 and NKJV** can also load through [API.Bible](https://api.bible/) when enabled for your installation.
- **Any of the six** can use an authorized personal file. If you have a copy saved locally, it takes priority. A missing chapter in your copy does not trigger a network lookup.

Study Buddy asks before loading chapters from a provider in a session. The server requests the book and chapter and returns the text and attribution with caching disabled. API.Bible also receives a display report from the browser with the supplied usage token and randomly generated device and session identifiers. These identifiers are separate from Study Buddy accounts. The reading preference can sync between devices. The chapter text does not sync.

## Add a personal copy

Open **Online → Use a personal Bible file offline**. Choose the correct edition and a file you have permission to use. Check the verse and chapter counts, then choose **Save on device**. Replacing or removing an existing copy requires confirmation. The app checks the references. It cannot verify the wording or which edition the file contains.

Use a UTF-8 text file up to 32 MB. These examples use placeholder text.

- TXT uses one verse per line, such as `2 Chronicles 22:2 Example text`.
- TSV uses four tab-separated columns in the order `book`, `chapter`, `verse`, `text`. The header is optional.
- JSON uses an array such as `[{"book":"2CH","chapter":22,"verse":2,"text":"Example text"}]`.

Files use the reader’s 66-book numbering. You can supply just the passages you need. The copy stays in this browser’s local database for your account. Keep your original file, since clearing site data also removes personal copies.

## Optional server configuration

After confirming access in the API.Bible dashboard, set `API_BIBLE_KEY` on the server and set `API_BIBLE_EDITIONS` to a comma-separated list of the approved IDs. Supported IDs are `nasb1995`, `nasb2020` and `nkjv`. See the commented environment settings in [compose.yaml](../compose.yaml). Keep the key out of source control. Recreate the container and refresh the app after changing these values.

The server exposes only enabled edition IDs to signed-in clients. If a chapter request fails, retry or open the passage on Bible Gateway. The app does not substitute another translation.
