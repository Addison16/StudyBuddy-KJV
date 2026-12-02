# Study Buddy KJV

A King James Bible study app you host yourself, for a family, a small group or a church. Read the KJV, mark it up, keep notes, work through guided studies, write your own studies and share them, and get help with hard questions. It runs as one Docker container, works offline once it has loaded, and installs on a phone like an app.

> **Status: first build.** Every study and answer is labeled **Draft** until someone on your server reads it and marks it **Reviewed**. Please read the content before you lean on it.

## What it does

**Read**
- The full KJV (1769 text), with paragraph or verse-by-verse layout, a book font or a plain one, Parchment, Sepia and Night themes, text size, and words of Christ in red.
- Tap a verse for highlighters, underlines, bookmarks, notes, copying and sharing. A note always keeps its verse pinned on top while you write.
- A study panel beside the text: plain meanings of old KJV words, Strong's Hebrew and Greek, related verses, translators' notes and a short introduction to every book.
- Search the whole Bible.

**Study**
- 15 guided studies on three shelves (First Steps, Growing and Deep Waters), 177 sessions in all. Each study is marked with a depth from Ankle deep to Waters to swim in, so people can pick one that fits. Each session mixes reading, teaching, questions with explained answers, memory verses, prayer and a step to take.
- "Where Christians differ" sections where Bible-believing churches disagree, such as baptism, spiritual gifts and the millennium.
- 6 reading plans, 5 memory verse sets with spaced review, and follow-up reminders.

**Write and share**
- A study builder with 12 templates (book, verse by verse, topical, character, word study, small group and more).
- Studies are private until you share them. Shared studies go up right away, and an admin can review them on a board and take one down with a reason. The author gets a note saying why.
- Export a study as a `.sbstudy` file and import it on any Study Buddy server. Pictures and PDFs travel with it, and uploads show their progress.

**Answer hard questions**
- The 20 questions people most often ask about the faith, each with what the Bible says, the reasoning step by step, sourced evidence labeled Established, Majority view or Debated, common pushbacks, and a short way to say it. A practice mode helps you say it in your own words.

**Ask (optional AI help)**
- Off until an admin turns it on. People can sign in with OpenRouter in one step, or paste a key for Anthropic, OpenAI, Google, xAI, Mistral or DeepSeek, or point at a local Ollama or LM Studio.
- An admin can share one key with everyone, with a daily limit per person. This is off by default.
- The assistant looks verses up in the KJV on your server rather than quoting from memory, and can read a person's own notes when they allow it.

**Run it**
- Accounts for many people. The first person to open the app sets it up and becomes the admin. Others join by invite link (the default), by signing up and waiting for an admin to approve them, or by signing up freely.
- Admins can add, edit, disable and delete accounts, and reset a password. A reset gives a temporary password, and the person must choose a new one the next time they sign in.
- Notes, highlights and progress sync between a person's devices and keep working offline. If the same note is edited in two places, both versions are kept.
- Nightly database backups, downloadable from the Admin page.
- Everyone can download all their data, or delete their account.

## Quick start

You need Docker with Compose.

```sh
git clone https://github.com/Addison16/StudyBuddy-KJV.git
cd StudyBuddy-KJV
docker compose up -d --build
```

Open `http://<this-computer>:8080` and create the admin account. The first build downloads the Bible data and takes a few minutes.

Phones only keep the app offline and let you add it to the Home Screen over HTTPS. For a server on the internet, put Caddy in front with the included file:

```sh
# Put your domain in docker/Caddyfile, then:
docker compose -f compose.yaml -f docker/compose.caddy.yaml up -d --build
```

The [admin guide](docs/admin-guide.md) covers settings, invites, AI, backups, restoring, updates and a forgotten admin password.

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
| `pnpm data:content` | Rebuilds and checks only the studies, answers and helpers |
| `pnpm verse "John 3:16"` | Prints a verse or passage, to check quotes while writing |
| `pnpm test` | Runs the unit and API tests |
| `pnpm typecheck` | Type-checks every package |
| `pnpm build` | Builds the web app and the server bundle |
| `pnpm start` | Runs the built server |
| `node e2e/smoke.mjs` | Clicks through a running server in a real browser (needs Playwright) |

Layout:

```
apps/server        Fastify API, SQLite (node:sqlite), sync, uploads, AI gateway, backups
apps/web           React app, offline storage (Dexie), service worker
packages/shared    Verse references, book list and shared types
packages/bible-data  Downloads and builds the Bible library, and compiles content/
content/           Studies, templates, answers, word helper and book introductions, in Markdown
docker/            Dockerfile, Caddy files
docs/              Admin guide, content guide and design decisions
```

## Writing content

Studies, answers and helpers are plain Markdown files in `content/`. The build checks every quotation word for word against the KJV and fails if a quote or reference is wrong. See the [content guide](docs/content-guide.md).

## Sources and credits

- **King James Version**, 1769 standard text, with Strong's numbers, from [eBible.org](https://ebible.org/kjv/). Public domain.
- **Strong's Hebrew and Greek dictionaries** from [Open Scriptures](https://github.com/openscriptures/strongs). Data files CC BY-SA.
- **Cross references** from [OpenBible.info](https://www.openbible.info/labs/cross-references/), drawn mainly from the Treasury of Scripture Knowledge. CC BY 4.0.

The files are downloaded by `pnpm data` and are not stored in this repository. See `packages/bible-data/sources.json`.

## License

[AGPL-3.0](LICENSE). You can run, change and share Study Buddy freely. If you run a changed version for other people, you must offer them your source code too.
