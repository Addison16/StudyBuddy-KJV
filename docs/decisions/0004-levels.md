# 0004. Reading levels, seals, practice rounds and the group page

Date: 2026-12-03. Status: accepted, open to change.

The owner asked for this:

> I would like you to design a leveling system for the app that lets you level up the more you read and unlock achievements like it's a fun learning game as well for people

The design is in the Levels tab of the build plan. It was built in four steps: Count, Collect, Play and Together. This record says what was built and the choices behind it.

## What a person sees

- **A line after each chapter.** When a person reaches the end of a chapter and has stayed long enough to read it, the line reads "Psalm 23 read. 6 points." with their level and a short bar. The first time, it asks whether they want levels and achievements: **Yes**, **Quietly** or **No thanks**.
- **Cards** for a new level or new seals. Scripture is never interrupted: a card waits while a chapter or a practice round is open, and shows when the person moves on.
- **A tree** on Home that grows with their level, and a **Progress** tab, now first in My Study, with level, stage, days in the Word, weeks kept, books read, seals and the four practice games.
- **Practice rounds**: Word match, Books in order, Finish the verse and Where is it found. Five questions a round, with the right answer and its verse shown after each one.
- **A group page**, only when the admin turns it on, with one shared goal in chapters and the list of people who chose to join.

## Points

| What | Points |
|---|---|
| Each verse of a chapter read or heard in the app | 1 (once a chapter a day) |
| A study session, by depth | 25, 50, 75 or 100 |
| A memory verse reviewed | 5 (once a verse a day) |
| A verse learned by heart | 50 (once a verse) |
| One of the 20 answers practiced | 30 (once an answer) |
| An old word met in the word helper | 2 (once a word) |
| The daily goal met | 10 (once a day) |
| A right answer in a practice round | 2 (the first 3 rounds a day) |

A chapter counts only when the person stayed long enough to read it: one second for every ten words, which is about 600 words a minute. A real reader never meets that floor; only flicking through does. Listening to a whole chapter counts in full. A day runs from 3 AM to 3 AM, so a late reader's chapter counts for the day they are still in.

Level n needs 25 × n × (n − 1) / 2 points. A new reader reaches level 2 on the first day. One time through the whole Bible lands just past level 50, and levels never stop.

Seven stages name the tree: Seed, Sprout, Sapling, Young tree, Rooted tree, Fruitful tree and Flourishing tree. A stage names the tree, never the person.

## Seals

There are 200 seals in 12 families: first steps, books, chapters, landmarks, studies, memory, words, answers, days, plans, practice and together. A seal once earned is never taken away.

## How it is counted

Every counted act is one small record in the person's own synced data, such as `c:20261203:PSA:23` for Psalm 23 read on 3 December. A record is written once and never edited, and its id is built from what happened, so two devices that read offline make the same record and the server keeps one. Totals are never stored: one function, `fold` in `packages/shared/src/game.ts`, reads the records and returns everything on screen. So nothing can be counted twice or lost, and the order records arrive in does not matter.

## Practice rounds

The questions are built from the app's own text: the word helper's meanings, the order of the books, and the KJV verses of the five memory sets, the verses of the day and the person's own memory verses. No question is written by AI. The content build checks every word, every cut verse and a hundred sample rounds of each game against the KJV.

A round counts when its fifth answer is given. Up to 20 rounds a day are logged, and the first 3 earn points.

## The group page

- **Off by default.** The admin turns it on under Admin, Group, and only while levels are on.
- **Joining is a choice.** A person who joins shows to others who joined with four things: name, level, stage and chapters read this week. Never points, notes or what they read.
- **No ranking.** The list is sorted by name.
- **One goal**, a number of chapters with a start day and an optional end day. Every chapter a joined person reads or hears in the app counts once a day. Chapters marked by hand do not.
- **The total never drops.** When someone leaves or clears their history, what they added stays in the total without their name. One number is kept for a person who leaves, so leaving and joining again adds nothing.
- **Turning levels Off leaves the group page.** The app says so before it switches. What the person added stays in the total without their name. If the switch was made offline or on another device, the server takes them off the list as soon as the setting reaches it.
- **Credit.** When the goal is reached, everyone joined at that moment with at least one chapter counted earns With one accord.
- The admin sees the total and how many joined, never a name.

## Settings

Each person, under Settings, Levels: **On**, **Quiet** (tree and Progress tab only, no cards or line after a chapter) or **Off**; a daily goal of none or 1 to 4 chapters; and **Clear my reading history**. Chapters are still marked read and plan days still tick with the game off.

The admin, under Admin, Server: **Levels and achievements**, on by default. Turned off, no one sees them and the group page closes.

## Left out on purpose

- A daily streak that resets. Days in the Word count up and never reset, and a week is kept with five days of seven.
- A public leaderboard or any ranking.
- Reminders by notification. They would be opt-in and are listed for later.
- Unlocking tools or content by level. Every tool and verse stays open to everyone.
- Penalties of any kind, and anything to buy.
- AI-written quiz questions.
