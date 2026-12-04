# 0002. Where the first build differs from the plan

Date: 2026-12-02. Status: accepted, open to change.

The plan's technical tab named libraries and features. A few changed during the build, each to keep the image smaller, the setup simpler, or the work finishable in one night. None of them closes a door.

## Different tools

| Plan | Built | Why |
|---|---|---|
| better-sqlite3 and Drizzle | `node:sqlite`, built into Node 22, with plain SQL and numbered migrations | No native module to compile for each chip type. The queries are few and simple. |
| Node.js 26 | Node.js 22.13 or newer | The current long-term release on the build machine and in the official images. Nothing depends on a newer version. |
| A read-only `library.db` with FTS5 search | Compressed JSON files (`kjv.json.gz`, `strongs.json.gz`, `related.json.gz`, `content.json`) loaded into memory, with a simple word search | Smaller, quick to build, and the whole KJV searches in a few milliseconds. FTS5 can come back if search needs ranking or stemming. |
| `@tus/server` | A small tus 1.0 server of our own (core, creation and termination), with `tus-js-client` in the browser | The library pulled in many dependencies for three endpoints. The protocol is the same, so uploads still resume. |
| TanStack Router and Query | React Router, and Dexie live queries for data | Most data lives on the device and comes from Dexie, so a query cache added little. |
| Tailwind and Radix | Plain CSS with design tokens as CSS variables, and hand-built sheets, tabs and switches | Fewer moving parts. The themes switch by changing variables, as planned. |
| Anthropic, OpenAI and Google SDKs | Two adapters: the Anthropic SDK, and the OpenAI SDK for every OpenAI-compatible service | Google, xAI, Mistral, DeepSeek, OpenRouter, Ollama and LM Studio all accept the OpenAI format, so one adapter covers them. |
| ESLint, Prettier, axe | TypeScript strict mode, Vitest and a Playwright smoke script | Time. Linting and accessibility checks are good next steps. |

## Features changed or not yet built

- **No commentaries or Bible dictionary yet.** Matthew Henry, Jamieson-Fausset-Brown and a Bible dictionary are not included. The study panel has words, Strong's, related verses, translators' notes and book introductions. Commentaries need a careful import and their own review.
- **No email.** There is no SMTP setting. Admins make password reset links in Admin, People, and a locked-out admin runs `reset-admin` on the server (see the [admin guide](../admin-guide.md)). Invites are links the admin sends however they like.
- **Highlights were per verse at first.** Since the upgrade after 0.4.0, a highlight or underline can also cover just a few words: press and hold, or drag, and pick a color. Notes can cover a range of verses.
- **AI answers that a Claude model declines** are retried on a fallback model where the API supports it, so a person gets an answer instead of a refusal on ordinary Bible questions.
- **The AI never quotes Scripture from memory.** It looks verses up with tools that read the KJV on the server, and it reads a person's notes only when they ask it to.

## Additions not in the plan

- **References are read the way people write them**, including `Romans 1:24, 26`, `Daniel 7:18, 27` and `Jude 3`. The content build checks every quotation word for word against the KJV.
- **`pnpm verse`** prints any verse or passage, so writers can copy quotes exactly.
- **Restoring a backup does not lose work on devices.** A device that synced past what a restored server holds starts over, takes the restored data, and sends back anything newer it still has.
