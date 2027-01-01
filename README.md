<div align="center">

# Study Buddy KJV

**A King James Bible study app you host yourself, for a family, a small group or a church.**

Read the KJV, mark it up, keep notes, work through guided studies, write your own and share them, and get help with the hard questions people ask about the faith. One Docker container. Works offline. Installs on a phone like an app.

[![Checks](https://github.com/Addison16/StudyBuddy-KJV/actions/workflows/ci.yml/badge.svg)](https://github.com/Addison16/StudyBuddy-KJV/actions/workflows/ci.yml)
[![Image](https://github.com/Addison16/StudyBuddy-KJV/actions/workflows/image.yml/badge.svg)](https://github.com/Addison16/StudyBuddy-KJV/pkgs/container/studybuddy-kjv)
[![License: PolyForm Noncommercial](https://img.shields.io/badge/license-PolyForm%20Noncommercial-8a2c22)](LICENSE)
![Docker: amd64 and arm64](https://img.shields.io/badge/docker-amd64%20%7C%20arm64-2496ED?logo=docker&logoColor=white)
![Works offline](https://img.shields.io/badge/PWA-works%20offline-5a3e2b)

[Features](#features) · [Screenshots](#screenshots) · [Quick start](#quick-start) · [Settings](#settings) · [AI help](#ai-help-optional) · [Development](#development) · [Contributing](#contributing)

<img src="docs/screenshots/desktop-verse-tools.jpg" alt="The reader on a computer, with John 3:16 highlighted and the verse tools open" width="860">

</div>

> **Status: early release.** Every built-in study and answer is labeled **Draft** until someone on your server reads it and marks it **Reviewed**. Please read the content before you lean on it.

## Features

### Read
- The full **King James Version** (1769 standard text), with paragraph or verse-by-verse layout, a book font or a plain one, Parchment, Sepia and Night themes, adjustable text size, and the words of Christ in red.
- Tap a verse for **highlighters in six colors, underlines, bookmarks, notes, copy and share**. To mark just a few words, press and hold (or drag) across them and pick a color. A note keeps its verse pinned on top while you write.
- **Downloadable translations** include Geneva 1599, Webster 1833, Young's Literal, Darby, Douay-Rheims 1899, ASV 1901, World English Bible and Berean Standard Bible. The KJV stays the default.
- **Translation history** is available from the info icon beside each Bible in **Read** or **Online**, and from **About** in **Compare**. See who translated it, when and why, what texts they used and an example to look for. Histories work offline and leave the selected Bible and passage in place.
- **[Online Bibles](docs/online-bibles.md)** include NASB 1995, NASB 2020, LSB, NKJV, NRSVue and NET. Tap a verse and choose **Versions** to compare it with the KJV, or open **Online** to read a chapter. An authorized personal file also works offline in the reader.
- Choose [**Classic, Nightfall, Olive Press or Daybreak**](docs/releases/v0.5.22.md) in Settings → Appearance or tap **Aa** in a chapter. Home, the reader, study cards, menus and AI chat share the design. You can hide banner artwork and study covers, follow your device’s light or dark mode, and adjust spacing and animations.
- **Compare two Bibles** verse by verse. Select two English editions, swap sides and show or hide differences. Choose columns or stacked pairs, including on phones.
- **Hebrew and Greek interlinear** with English word meanings, optional transliteration and Strong’s links. Tap Hebrew or Greek in a chapter to download that testament for offline use. The KJV stays unchanged.
- **Listen to a person read the KJV.** Every chapter plays from public-domain LibriVox recordings, with the reader named, back and forward 15 seconds, speed, and the next chapter following on by itself. Keep a book on the device for offline listening, with a progress bar while it downloads. The device's own voice is still there in Settings.
- A **study panel** beside the text: plain meanings of old KJV words, **Strong's Hebrew and Greek**, related verses (cross references), translators' notes and a short introduction to every book.
- **Reference notes** you can switch between like translations: the 1611 translators' margin notes, the Scofield Reference Notes (1917), the full Treasury of Scripture Knowledge, John Gill, Matthew Henry (concise and complete), Jamieson-Fausset-Brown, Barnes, Adam Clarke, John Wesley, Spurgeon's Treasury of David, Dr. Gene Kim's verse-by-verse commentary, [study notes and links to Dr. Peter S. Ruckman's teaching](docs/kjv-accuracy.md#peter-s-ruckman-study-notes), J. C. Ryle on Matthew, links to Dr. Kent Hovind's creation seminars and his seminar notebook, and **links to 3,413 of Spurgeon's sermons** on the verses they preach on. Quotations credit the author and work. Study Buddy labels its own notes separately. You can download the notes for offline reading. External articles and videos need a connection.
- The text is **checked word for word** against the Pure Cambridge Edition and two other copies. See [how accurate the text is](docs/kjv-accuracy.md).
- **Bible dictionaries**: Easton's and Smith's Bible dictionaries, Nave's Topical Bible and Torrey's New Topical Textbook, searchable by name or word. Every reference opens its verse, and a **Topics** tab in the study panel shows where these works cite the verse you are reading.
- **Books and charts** to read as PDFs: Clarence Larkin's *Dispensational Truth*, *The Book of Revelation* and *The Book of Daniel*, and Bullinger's *Companion Bible* appendixes.
- Search the whole Bible.

### Study
- [**Old Testament texts**](docs/kjv-accuracy.md#old-testament-comparisons) in **Compare** and **Reference**. Read JPS 1917, Hebrew, Brenton’s Septuagint and the Syriac Peshitta. Compare English study drafts from Lucianic Greek and Syriac in 2 Kings 8 and 2 Chronicles 21–22. Search **Answers** for **Ahaziah** to see the manuscripts, family and reigns.
- [**Apocrypha & other writings**](docs/releases/v0.5.15.md) in Studies and Group. Read all 14 parts of the 1611 KJB Apocrypha, with a separate shelf for 1, 2 and 3 Enoch, Jubilees and Jasher. Compare passages against the KJV and practice answering 19 questions. The Bible picker and reading goals stay at 66 books. [Phone preview](docs/screenshots/phone-apocrypha.jpg) · [Group study preview](docs/screenshots/desktop-apocrypha.jpg).
- **[KJV “Errors”](content/studies/21-ruckman-genesis.md)** covers 24 questions in three studies. Continue with [Israel’s kings](content/studies/22-ruckman-kings.md) and [the Gospels and Acts](content/studies/23-ruckman-gospels.md). Each lesson cites Dr. Peter S. Ruckman’s [*The “Errors” in the King James Bible*](https://kjv1611.org/products/the-errors-in-the-king-james-bible). The original Study Buddy lessons work offline. Buying the book is optional.
- **[Does Jesus have to be God?](content/studies/24-does-jesus-have-to-be-god.md)** takes up six objections in [Dinx the Puppet’s video](https://www.youtube.com/watch?v=hRNK6ypze2U). [Questions Christians hear](content/studies/25-questions-christians-hear.md) adds six conversations on the Trinity, the cross, saving faith, Scripture, KJV English and forgiveness. Search **Dinx** in Studies or Answers. Each session links to a practice answer and timestamped commentary. Only the videos need a connection.
- **25 guided studies, 238 sessions** across First Steps, Growing and Deep Waters. Each study shows its depth, from *Ankle deep* to *Waters to swim in*, so people can pick one that fits.
- **[Edit cover](docs/releases/v0.5.24.md)** on a study to choose from 12 offline illustrations or upload a JPEG, PNG or WebP photo. Zoom and drag to frame it, pick a color treatment or restore the original. Changes to built-in studies and other authors’ studies stay on your account. Set a cover for your own study under **Details**. Publishing and exporting include the full photo and framing.
- **[Was Yahweh a Canaanite storm god?](content/studies/20-yahweh-and-baal.md)** in Deep Waters. Compare the KJV, the Ugaritic rain texts, Soleb and the Moabite Stone. Follow links in both directions from *Jehovah and the desert-god claim*. All built-in handouts, including Kennedy’s paper, come with **Studies and answers**. To [save four more PDFs offline](docs/releases/v0.5.23.md#read-the-documents-offline), open **Study documents** on each device while connected. These personal copies stay in that account’s local browser storage and do not sync or travel in exports.
- **[Jehovah’s Witnesses and the KJV](content/studies/19-jehovahs-witnesses.md)** in Deep Waters. Four sessions follow the Son’s role in creation, Thomas’s confession, the work of the Holy Ghost and the saving work of Christ. Search **Answers** for **JW** to check each teaching against its published source and follow [Dr. Gene Kim’s lesson](https://www.youtube.com/watch?v=sD394RalU1k) by timestamp.
- **[Seeking God First in Marriage](content/handouts/marriage-kjv.pdf)** under Growing. Three 15-minute sessions cover everyday disagreements, worry and the responsibilities of husbands and wives. Read Ephesians 5:21-33 in full, write privately or print the three-page guide for discussion.
- **[How do we know Jesus is God?](content/handouts/is-jesus-god.pdf)** in Deep Waters. Seven KJV sessions follow Jesus’ claims, Isaiah 53, the earthquake and darkness at the cross, the empty tomb and Thomas’s confession. The five-page guide pairs KJV readings with ancient records and compares Christian and atheist writers on the historical evidence.
- **[Jehovah and the desert-god claim](docs/studies/Jehovah-KJV-Study.pdf)** on the Deep Waters shelf. Compare the KJV, the Hebrew name YHWH and the Moabite Stone in six sessions with linked sources and a group discussion guide.
- Each session mixes reading, teaching, questions with explained answers, memory verses, prayer and a step to take.
- **"Where Christians differ"** sections where Bible-believing churches disagree, such as baptism, spiritual gifts and the millennium.
- **6 reading plans**, **5 memory verse sets** with spaced review, and **follow-up reminders** for questions you park while reading.
- **Optional email**: with an SMTP account and the server's address set (`SMTP_URL` and `PUBLIC_URL`), people can get a password reset link by email, admins can email invites and reset links, and anyone can turn on a reading reminder for days they have not read. Off by default.
- **Export my study**: notes, highlights, bookmarks and prayers as one document in Bible order with the words of each verse, downloaded as Markdown or printed and saved as a PDF (Settings, Your data). The full JSON download is still there too.
- **Verse pictures**: tap a verse, then Picture, to make an image of it to save or send, in six quiet backgrounds, three shapes and the reader's own fonts. It is drawn on the device, so it works offline.
- [**Bible timeline**](docs/history.md) from Creation to today. Drag the chart, zoom in or choose a milestone. Follow Scripture alongside 27 periods of world history. Compare the 58 Ussher entries with a separate 501-event chronology.
- [**Church history**](docs/history.md#church-history) from Jesus and the apostles to modern denominations. Trace a branch or explore 69 entries by date, with Bible passages, historical sources and a guide to BC, AD, BCE and CE.
- [**World religions**](docs/history.md#world-religions) with Islam and six other traditions. Compare milestones with Christian history. **Why we disagree** covers 18 questions with KJV readings and sources for the teachings discussed.
- **Bible families** with 3,066 searchable people, a chart comparing 23 lifetimes from Adam to Joseph, and verse links for both Gospel genealogies. Explore how population could grow from three families after the Flood in the [interactive study](docs/history.md#population-after-the-flood).
- [**Adams’ complete 1881 chart**](docs/history.md) with 116 guided stops, KJV links, year and word search, pinch zoom and optional offline storage. Open the Great Wall illustration from the world timeline to compare Adams’ caption with UNESCO’s dating.
- [**Documents timeline**](docs/history.md) with 89 highlights and 433 additional museum records. Explore the Dead Sea Scrolls, Textus Receptus, Jesus Christ, the resurrection and English Bibles. Compare eleven questions against KJV passages and historical sources, including [the Star of Bethlehem](docs/history.md#the-star-of-bethlehem).
- [Private commentary imports](docs/private-commentary.md) with a file preview, verse ranges, downloadable examples and a CSV template. Each reader imports their own material on each device.
- A **map of Bible places**: the study panel's Places tab maps every place named in the chapter, and the Bible places page finds any of 1,189 places by name with every KJV verse that names it. It is drawn from a bundled outline, so it works offline, and marks places whose location scholars still dispute. Data from OpenBible.info (CC BY 4.0) and Natural Earth.
- A **prayer list** in My Study: add a prayer (or tap Pray on a verse), mark the days you prayed, and mark it answered with how God answered. Share one with the group page if you like, and others who joined can tell you they prayed.

### Grow as you read
- **Levels and achievements.** Every verse read or heard earns a point, and studies, memory verses and practice add more. Levels grow a **tree** on your Home page, and there are **202 seals** to earn, from your first chapter to every book of the Bible.
- **Practice rounds**: Word match, Books in order, Finish the verse and Where is it found. Every question is built from the KJV text, never written by AI.
- No streak that resets, no leaderboard, nothing taken away. Each person can turn it to Quiet or Off.
- An optional **group page** with one shared goal in chapters, such as the Gospels by Easter, for people who choose to join. Sorted by name, never ranked.

### Write and share
- A **study builder with 12 templates**: book study, verse by verse, topical, character, word study, small group and more.
- Studies are **private until you share them** with your server. Shared studies go up right away; an admin can check them on a **review board** and take one down with a reason, which the author sees.
- **Export and import** a study as a `.sbstudy` file to move it between Study Buddy servers. Pictures and PDFs travel with it, and every upload shows its progress so nobody closes the app mid-upload.

### Answer hard questions
- **37 questions about the Christian faith.** Each answer gives KJV passages, reasons, sources, objections and a short way to say it. **Comparing beliefs** separates published teachings from commentary. Claims about science and history use *Established*, *Majority view* or *Debated*.
- A **practice mode** helps you put the answer in your own words.

### Ask (optional AI help)

- In a verse note, [proofread or rewrite](docs/releases/v0.5.21.md) the selected words or the whole note. Review the suggestion before applying it. Writing help works independently of Ask and its research settings.
- [ChatGPT inside Study Buddy](docs/chatgpt.md) lets readers with an eligible plan move the floating chat button, attach a KJV verse and return to the conversation after following a reference.
- Off until an admin turns it on. Works with **OpenRouter, Anthropic, OpenAI, Google, xAI, Mistral, DeepSeek**, or a local **Ollama** or **LM Studio**. See [AI help](#ai-help-optional).
- The assistant looks verses up in the KJV on your own server rather than quoting from memory, and can read a person's own notes only when they allow it.

### Run it for your people
- **Accounts for many people.** The first person to open the app sets it up and becomes the admin. Others join by invite link (the default), by signing up and waiting for approval, or by signing up freely.
- Admins can add, edit, disable and delete accounts, and reset passwords.
- Notes, highlights and progress **sync between devices and keep working offline**. If the same note is edited in two places, both versions are kept.
- **Nightly database backups**, downloadable from the Admin page.
- Everyone can **download all their data** or delete their account.

## Screenshots

<table>
  <tr>
    <td width="20%"><img src="docs/screenshots/phone-home.jpg" alt="Home on a phone"><br><sub>Home</sub></td>
    <td width="20%"><img src="docs/screenshots/phone-reader.jpg" alt="Reading the KJV on a phone"><br><sub>Reader</sub></td>
    <td width="20%"><img src="docs/screenshots/phone-study.jpg" alt="A guided study on a phone"><br><sub>Guided study</sub></td>
    <td width="20%"><img src="docs/screenshots/phone-answer.jpg" alt="An answer to a hard question on a phone"><br><sub>Answers</sub></td>
    <td width="20%"><img src="docs/screenshots/phone-night.jpg" alt="The reader in the Night theme"><br><sub>Night theme</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="20%"><img src="docs/screenshots/phone-levels-chapter.jpg" alt="The line after a chapter, with points and level"><br><sub>After each chapter</sub></td>
    <td width="20%"><img src="docs/screenshots/phone-levels-tree.jpg" alt="Your tree on the Home page"><br><sub>Your tree</sub></td>
    <td width="20%"><img src="docs/screenshots/phone-levels-progress.jpg" alt="The Progress tab"><br><sub>Progress</sub></td>
    <td width="20%"><img src="docs/screenshots/phone-levels-practice.jpg" alt="A Word match practice question"><br><sub>Practice rounds</sub></td>
    <td width="20%"><img src="docs/screenshots/phone-levels-group.jpg" alt="The group page with a shared goal"><br><sub>Group page</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/desktop-reader.jpg" alt="The reader on a computer"><br><sub>Reader with the study panel</sub></td>
    <td width="50%"><img src="docs/screenshots/desktop-studies.jpg" alt="The studies shelves on a computer"><br><sub>Studies, sorted by depth</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/desktop-answer.jpg" alt="A hard question answered on a computer"><br><sub>Hard questions, with evidence labels</sub></td>
    <td width="50%"><img src="docs/screenshots/desktop-study-builder.jpg" alt="The study builder"><br><sub>Study builder with templates</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/desktop-review-board.jpg" alt="The admin review board"><br><sub>Admin review board</sub></td>
    <td width="50%"><img src="docs/screenshots/phone-setup.jpg" alt="First-run setup on a phone" width="45%"><br><sub>First-run setup creates the admin</sub></td>
  </tr>
</table>

## Quick start

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose. A prebuilt image for Intel/AMD and ARM (Raspberry Pi, most NAS boxes) is published at `ghcr.io/addison16/studybuddy-kjv`.

```sh
git clone https://github.com/Addison16/StudyBuddy-KJV.git
cd StudyBuddy-KJV
docker compose up -d
```

Open `http://<this-computer>:8080` and create the admin account. That's it.

To build the image yourself instead of pulling it, run `docker compose up -d --build`. The first build downloads the Bible data (about 20 MB) and takes a few minutes.

### Phones and HTTPS

Phones only keep the app offline and let you add it to the Home Screen over HTTPS. For a server on the internet, put Caddy in front with the included file, which gets a certificate for you:

```sh
# Put your domain in docker/Caddyfile, then:
docker compose -f compose.yaml -f docker/compose.caddy.yaml up -d
```

### Update

```sh
docker compose pull && docker compose up -d
```

The database is upgraded in place when the new version starts. Making a backup first (Admin, Storage and backups) is a good habit. What changed in each version is in the [changelog](CHANGELOG.md).

The [admin guide](docs/admin-guide.md) covers first-time setup, invites, the review board, AI, backups, restoring, updates and a forgotten admin password.

## Settings

Set these in `compose.yaml` under `environment:`. Everything else is set in the app on the **Admin** page.

| Variable | Default | What it does |
|---|---|---|
| `PUBLIC_URL` | empty | The address people use, such as `https://study.example.org`. Used in invite and reset links. Set it when a proxy sits in front. |
| `SMTP_URL` | empty | Turns on email, together with `PUBLIC_URL`. An SMTP account, such as `smtps://user:password@smtp.example.com:465` (or `smtp://...:587`). See Email below. |
| `SMTP_FROM` | `Study Buddy <no-reply@your-domain>` | The sender, such as `Grace Church Bible <bible@example.org>`. |
| `TRUST_PROXY` | `false` | Set to `true` behind Caddy or another reverse proxy. |
| `TZ` | `America/Chicago` | The time zone for nightly backups. |
| `BACKUP_HOUR` | `3` | The hour (0 to 23) for the nightly backup. |
| `BACKUP_KEEP_DAYS` | `14` | How many days of nightly backups to keep. |
| `PORT` | `8080` | The port inside the container. |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. |
| `DATA_DIR` | `/data` | Where the database and uploads live. |

All data lives in one Docker volume mounted at `/data`: the database, uploads, backups and the key that encrypts saved AI keys. Back up that volume and you have everything.

## AI help (optional)

In **Ask** or a connected ChatGPT conversation, tap **KJV · Standard** to choose Standard, Deep Study or Research. Pick a perspective and compare commentaries, inspect the KJV verses behind an answer, or attach an excerpt from a book or a saved correction. Research adds a second call to the same model and can cost more. [How to use and test KJV study](docs/ai-study.md).

AI help is **off by default**. An admin picks one of three modes under **Admin, AI**:

| Mode | What happens |
|---|---|
| Off | No AI features appear. |
| People bring their own key | Each person connects their own account in Settings and is billed for their own use. |
| One shared key | Everyone uses a connection the admin sets up, with a daily limit per person (30 by default). |

| Provider | How to connect |
|---|---|
| [OpenRouter](https://openrouter.ai/) | Sign in, use a one-time code, or select **API key → OpenRouter** to use a key you already have. |
| [Anthropic](https://console.anthropic.com/), [OpenAI](https://platform.openai.com/), [Google Gemini](https://aistudio.google.com/), [xAI](https://console.x.ai/), [Mistral](https://console.mistral.ai/), [DeepSeek](https://platform.deepseek.com/) | Paste an API key. |
| [Ollama](https://ollama.com/), [LM Studio](https://lmstudio.ai/) | Point at the local server's address. Nothing leaves your network. |
| Any OpenAI-compatible service | Enter its address, and a key if it needs one. |

Keys are stored encrypted and are never sent back to the browser. The usage list shows how many questions each person asked, never what they asked.

### ChatGPT inside Study Buddy

Open **Your account → AI connections** to [connect your own eligible ChatGPT plan](docs/chatgpt.md) or sign in to OpenRouter. The standard self-hosted ChatGPT setup uses a one-time computer approval for a remote server. Direct HTTPS return requires an approved public plan client. The dot appears for a personal plan or key. Turn off **Floating chat dot** on this device and use **Ask** whenever you prefer. ChatGPT conversations in Study Buddy have their own local history.

### Open a separate chat

With AI help enabled, select a passage and tap **Ask**, or go to **Settings → AI help**. Choose **ChatGPT**, **Claude** or **Grok**. Preview the KJV question, tap **Copy prompt** and open the chat. Paste and send the question in your own account. You can bring the reply back to **Check a reply against the KJV**. It checks recognizable quotations beside references on the device. Open the passage to check the interpretation.

The chat opens separately. The link contains no question or notes. Only paste text you want the provider to see. To get answers inside the reader, choose a connected service in **Ask**. Hosted APIs and OpenRouter can charge separately. A local Ollama or LM Studio server reachable from the Study Buddy container can also answer directly. Never paste account passwords, session cookies or browser tokens.

### When OpenRouter sign-in fails

1. Check **Your connections** first. Earlier versions could show a failure after a successful sign-in.
2. If the return to the app fails, set `PUBLIC_URL` to the origin you actually use, such as `https://study.example.org`. Start and finish in the same signed-in browser. Use HTTPS for hosted installs. See the [OpenRouter sign-in guide](https://openrouter.ai/docs/guides/overview/auth/oauth).
3. For a container without a usable callback, select **Use a one-time code**. Keep that tab open, follow the OpenRouter link, and paste the code back in the original tab within ten minutes. Enter codes and keys only on a trusted, secure connection.
4. If OpenRouter itself refuses the network, the code route still requires their permission. [Contact OpenRouter](https://openrouter.ai/support) or use a different service. An existing [OpenRouter key](https://openrouter.ai/settings/keys) requires the server to be able to reach their API.

## Development

You need Node 22.13 or newer and pnpm 10 (`corepack enable`).

```sh
pnpm install
pnpm data          # download the KJV, Strong's and cross references, then build the library
pnpm dev:server    # API on http://localhost:8080 (data goes to DATA_DIR, default /data)
pnpm dev:web       # web app on http://localhost:5173, talking to the API
```

| Command | What it does |
|---|---|
| `pnpm data` | Downloads the sources, builds the Bible library and checks all the content |
| `pnpm data:notes` | Rebuilds only the reference notes |
| `pnpm data:verify` | Checks the KJV and the notes against independent copies and rewrites the reports in docs/reports |
| `pnpm data:content` | Rebuilds and checks only the studies, answers and helpers |
| `pnpm verse "John 3:16"` | Prints a verse or passage, to check quotes while writing |
| `pnpm test` | Runs the unit and API tests |
| `pnpm typecheck` | Type-checks every package |
| `pnpm build` | Builds the web app and the server bundle |
| `pnpm start` | Runs the built server |
| `node e2e/smoke.mjs` | Clicks through a running server in a real browser (needs Playwright). For the three browser checks, follow the setup below. |
| `node e2e/a11y.mjs` | Checks every main page with axe (WCAG 2.1 AA) in all three themes, on a phone and a computer |
| `node e2e/offline.mjs` | Serves the app over HTTPS through a proxy, then checks it installs, works with the network cut, and syncs a note written offline |

For the full browser suite, use a fresh test server with a temporary data directory. Generate a one-time account in the shell that runs all three checks. Keep the same environment for the whole run.

```sh
export SMOKE_USER="test$(openssl rand -hex 6)"
export SMOKE_PASSWORD="$(openssl rand -hex 24)"
node e2e/smoke.mjs && node e2e/a11y.mjs && node e2e/offline.mjs
unset SMOKE_USER SMOKE_PASSWORD
```

### Built with

React, Dexie (offline storage) and a service worker on the front end; Fastify and SQLite (`node:sqlite`) on the server; TypeScript throughout.

```
apps/server          Fastify API, SQLite, sync, uploads, AI gateway, backups
apps/web             React app, offline storage, service worker
packages/shared      Verse references, book list and shared types
packages/bible-data  Downloads and builds the Bible library, and compiles content/
content/             Studies, templates, answers, word helper and book introductions, in Markdown
docker/              Dockerfile, Caddy files
docs/                Admin guide, content guide and design decisions
```

## Contributing

Corrections, new studies and bug reports are welcome.

- **Found a problem?** [Open an issue](https://github.com/Addison16/StudyBuddy-KJV/issues) with what you did, what you expected and what happened. A screenshot helps.
- **Writing content.** Studies, answers and helpers are plain Markdown in `content/`. The build checks every quotation word for word against the KJV and fails if a quote or reference is wrong. Use `pnpm verse "Ref"` to copy quotes exactly. See the [content guide](docs/content-guide.md).
- **Changing code.** Fork, make a branch, and run `pnpm typecheck` and `pnpm test` before opening a pull request. The [design decisions](docs/decisions/) explain why things are the way they are.

### Contributor License Agreement

Study Buddy is licensed under the PolyForm Noncommercial License 1.0.0. So that the project can keep that license, grant commercial licenses, or move to a different license later, every contributor agrees to the [CLA](CLA.md) by adding this line to each commit:

```
Signed-off-by: Your Name <you@example.com>
```

`git commit -s` adds it for you. Commits without it will not be merged.

## Sources and credits

- **King James Version**, 1769 standard text, with Strong's numbers, from [eBible.org](https://ebible.org/kjv/). Public domain.
- **Strong's Hebrew and Greek dictionaries** from [Open Scriptures](https://github.com/openscriptures/strongs). Data files CC BY-SA.
- **Reference notes**: Scofield (1917), Matthew Henry (concise and complete), John Wesley and Spurgeon's Treasury of David from [CrossWire](https://www.crosswire.org/sword/modules/); the Treasury of Scripture Knowledge, John Gill, Jamieson-Fausset-Brown, Albert Barnes and Adam Clarke from [MySword](https://mysword-bible.info/). All public domain.
- **Dr. Gene Kim's verse-by-verse commentary** from [Real Bible Believers](https://realbiblebelievers.com/), under Creative Commons Attribution-ShareAlike ([their statement](https://realbiblebelievers.com/copyright-statements)). Not public domain and not covered by this project's licence: see NOTICE.
- **Dr. Peter S. Ruckman's teaching** is linked by page in the [Bible Believers’ Bulletin](https://kjv1611.org/pages/monthly-bulletin) and by time in public YouTube recordings. Study Buddy wrote the questions and comparison notes.
- **Dr. Kent Hovind's creation seminars** are linked, not copied: the videos stay on [Blue Letter Bible](https://www.blueletterbible.org/audio_video/hovind_kent/creation/Creation.cfm). His 2003 *Creation Seminar Notebook* is included whole and unedited as a PDF, under its own "free distribution only" permission; see NOTICE.
- **J. C. Ryle's Expository Thoughts on Matthew** from [CCEL](https://ccel.org/ccel/ryle/matthew). **Spurgeon's sermons** are linked, not copied: titles and texts from [CCEL's 63 volumes](https://ccel.org/ccel/spurgeon), and each opens on CCEL. Public domain.
- **Bible dictionaries**: Easton, Smith, Nave and Torrey from [CrossWire](https://www.crosswire.org/sword/modules/), checked against [CCEL](https://ccel.org/). Public domain.
- **Clarence Larkin's charts and books** (1918–1929) and **Bullinger's Companion Bible appendixes**, as scans from the [Internet Archive](https://archive.org/). Public domain in the US.
- Where each set came from and how it was checked is in [docs/kjv-accuracy.md](docs/kjv-accuracy.md).
- **Cross references** from [OpenBible.info](https://www.openbible.info/labs/cross-references/), drawn mainly from the Treasury of Scripture Knowledge. CC BY 4.0.

The files are downloaded by `pnpm data` and are not stored in this repository. See `packages/bible-data/sources.json`.

## License

Study Buddy is **free for noncommercial use** under the [PolyForm Noncommercial License 1.0.0](LICENSE).

- **You can** run it, change it and share it for personal study, a family, a church, a Bible study group, a school, a charity or any other noncommercial purpose.
- **You can't** sell it, charge for hosting it, or use it to make money without the author's permission.
- When you share a copy, include the [license](LICENSE) and the `Required Notice:` line from [NOTICE](NOTICE).

This is a *source-available* license, not an OSI-approved open source license. Versions released before 0.2.0 (tag `v0.1.0`) were published under AGPL-3.0 and stay under it. For a commercial license, [open an issue](https://github.com/Addison16/StudyBuddy-KJV/issues).
