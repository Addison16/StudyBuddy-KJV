# Content guide

The built-in studies, answers and helpers are plain Markdown files in `content/`. Anyone who can edit a text file can improve them. This guide explains the formats, the checks the build runs, and how content goes from Draft to Reviewed.

Studies people write inside the app use the study builder instead. These files are for what ships with every server.

## The teaching voice

- Teach what Bible-believing churches broadly share: the Trinity, the full deity and humanity of Christ, salvation by grace through faith, the authority of Scripture, the resurrection and the return of Christ.
- Where faithful Christians disagree (baptism, spiritual gifts, the millennium, election and so on), do not take a side. Add a short **Where Christians differ** paragraph that states each main view fairly and names what all of them agree on.
- Two things are not left open, by the owner's decision: **creation** and **the Bible's text**. Teach six-day creation about six thousand years ago and a worldwide flood, and treat the King James Bible (with the Hebrew and Greek texts behind it) as God's preserved word, including verses modern versions leave out, such as 1 John 5:7. Say plainly that other views exist and why the app does not follow them.
- Give creation-science arguments as what a named person argues ("Kent Hovind argues...", with the source), and say honestly when most mainstream scientists disagree. Never present a disputed claim as settled science, and never invent or stretch evidence.
- Do not recommend books by authors who teach or allow for evolution or old-earth creation, on any subject (the owner's decision, Dec 8 2026).
- Write plainly. Short sentences, everyday words, and explain any KJV word or church word the first time it appears.
- Quote the KJV exactly. Quote other books only when you can cite them, and label claims about history or science honestly.

## Checking your work

```sh
pnpm data:content          # compile content/ and check everything
pnpm verse "Romans 8:28"   # print a verse or passage, to copy a quote exactly
```

`pnpm data:content` fails, and so does the Docker build, if it finds any of these:

- A quotation that does not match the KJV. Any text in double quotes of 8 or more characters, followed by a reference in parentheses, is checked word for word. Punctuation and capital letters are ignored. Use `...` where you leave words out.
- A reference that does not exist, in a `read:`, `memorize:`, answer, introduction or "Go deeper" line.
- A check question without at least two options and one marked as the answer.
- An answer with a missing source or an unknown source label.
- An answer's "In a sentence" over 40 words, or a "Go deeper" study id that does not exist.
- A word helper entry whose example verse does not contain the word.
- A book without an introduction.

Only put a full reference in parentheses after a quote, such as `(Romans 8:28)`. Write `(verse 24)` or other remarks in the sentence instead, because the parentheses are read as a reference.

References can be written the way people write them: `John 3:16`, `Jn 3:16-18`, `Romans 8`, `1 Cor 13:4-7`, `Jude 3`, `Romans 1:24, 26`, `Daniel 7:18, 27`. Lists may be separated by `;`, `,` or `and`.

## Studies: `content/studies/NN-name.md`

```markdown
---
id: sure-of-salvation
order: 2
title: Sure of Your Salvation
promise: Learn what God has done to save you, and how you can know it is true.
depth: 1
minutes: 14
tags: salvation, assurance, grace, new believer
learn:
- What salvation is and why we need it
- How God's promises let you know you have eternal life
before:
- It helps to have read a few chapters of John, but nothing is required.
---

# Saved by grace
minutes: 14
read: Ephesians 2:1-10
teach: The first paragraph of teaching.
The next line is the next paragraph.
check: According to Ephesians 2:8-9, how are we saved?
- By grace through faith, as God's gift *
- By doing more good than bad
explain: Why the answer is right, with a quote and its reference.
reflect: A question to think or write about.
memorize: Ephesians 2:8-9
pray: A prayer prompt.
act: One step to take this week.
followup: Something to come back to later.
```

Front matter:

| Key | Meaning |
|---|---|
| `id` | A short name used in links. Never change it once a study ships, or people lose their progress. |
| `order` | Where it sits in the list. |
| `sourceBook` | Optional book key, currently `ruckman-errors`. The introduction shows the credit, the bookstore link and links to other studies of that book. Cite the printed pages in each lesson. The app controls the purchase URL. |
| `title` | The study's name. No quotes needed, even with a colon. |
| `promise` | One sentence on what the reader will gain. |
| `depth` | 1 Ankle deep (new to the Bible), 2 Knee deep, 3 Waist deep, 4 Waters to swim in. Depth 1 is shelved under First Steps, 2 under Growing, and 3 and 4 under Deep Waters. |
| `minutes` | Typical minutes per session. |
| `tags` | Comma-separated words for search. |
| `learn`, `before` | Lists shown on the study's first page. |

Each `# Heading` starts a session. Inside it, each line starting with a block key adds a block, in order:

| Block | What it shows |
|---|---|
| `read:` | The passage in full. Add `focus: Romans 8:1-4` on the next line to point at part of it. |
| `teach:` | Teaching. Each following line is a new paragraph. |
| `compare:` | After a teaching block, link to another built-in lesson with `compare: yahweh-and-baal/4`. Use the one-based session number. The study overview also links to the companion study. |
| `handout:` | After a teaching block, attach a PDF with `handout: jehovah-1 \| Lesson 1 and source links`. The file is `content/handouts/jehovah-1.pdf`. Use lowercase letters, digits and hyphens in a stable file name of up to 32 characters before the extension. Each distinct PDF ships once in the required offline study download. Keep files compact and record permissions in NOTICE. |
| `check:` | A multiple-choice question. Options are `- ` lines; end the right one with ` *`. Add `explain:` after the options. |
| `reflect:` | A question with a private answer box. |
| `memorize:` | A verse with an "Add to my memory verses" button. |
| `pray:`, `act:`, `followup:` | Prompts for prayer, a step to take, and something to come back to. |
| `minutes:` | Minutes for this session, if different from the study's. |

For a "Where Christians differ" paragraph, start a `teach:` line with those words.

## Templates: `content/templates.md`

Each template starts with `=== id`, then `name`, `bestFor`, `shape`, `depth` and `minutes` lines, then one session written like a study session. Its text is the hint the writer replaces.

## Answers: `content/answers/NN-name.md`

```markdown
---
id: resurrection
number: 15
group: Jesus
question: Did Jesus really rise from the dead?
study: sharing-your-faith
---

## In a sentence
One or two sentences, at most 40 words.

## What the Bible says
- 1 Corinthians 15:3-8 | What this passage shows, with a quote if helpful.

## Thinking it through
- One step of the reasoning per line.

## The evidence
- Established | A claim. | Author, Title (Publisher, Year) | https://optional-link

## Common pushbacks
### The objection, in the asker's words.
A reply. Each line is its own paragraph.

## Where Christians differ
Optional. Paragraphs separated by a blank line.

## How to say it
A short, warm answer in the first person, as someone might say it over coffee.

## Go deeper
read: 1 Corinthians 15; Luke 24
- Author, Title (Publisher, Year)
```

`study` is the id of the study suggested at the end. For an answer about one particular lesson, put `session: 2` after `study` in the front matter, using the one-based session number. The build checks the destination. The lesson links to that answer, its practice screen and any online Commentary sources. The answer links back to the lesson.

Evidence labels mean:

| Label | Use it when |
|---|---|
| Established | Historians or scientists of every belief accept it. |
| Majority view | Most specialists hold it, but some disagree. |
| Debated | Specialists are divided. |
| Teaching | Describe a belief in terms its adherents would recognise. Link to their own published explanation. |
| Commentary | Name the interpreter and link to the discussion, with a timestamp for video. |

Use the first three labels for claims about scholarly agreement. Teaching and Commentary appear in separate sections so readers can check an interpretation against both Scripture and the original publication. For a comparison, use the group **Comparing beliefs** and link each answer to its guided study with `study`. The study page links back to those answers.

Cite a source a reader can find. Check each source before including it.

## Word helper: `content/glossary.md`

One line per word: `- word | plain meaning | a verse where it appears`. The reader matches whole words, so add each form separately (`abide`, `abideth`). Leave out words that are common in modern English unless their meaning has changed.

## Book introductions: `content/intros.md`

```markdown
## ROM
author: Paul
date: About AD 57, from Corinth
purpose: What the book is for, in two or three sentences.
key: Romans 1:16-17; Romans 3:23-24; Romans 8:1
christ: How the book points to Christ. Quotes here are checked too.
```

The heading is the book's three-letter code: GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV.

Reading plans and memory verse sets are defined in `packages/bible-data/build-content.ts`.

## Draft and Reviewed

Everything starts as **Draft**. On each server, an admin can open a study or answer and choose **Mark as reviewed** once a trusted reader has gone through it, ideally a pastor or elder. The label shows who marked it and when. Changing a file does not reset the label, so review again after large changes.

When you change content in this repository, say in the pull request what you checked and against which sources.
