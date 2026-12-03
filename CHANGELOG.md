# Changelog

Every release of Study Buddy KJV, newest first. The Docker image for each one is at `ghcr.io/addison16/studybuddy-kjv:<version>`.

To update a running server: make a backup (Admin, Storage and backups), then run `docker compose pull && docker compose up -d`. The database upgrades itself when the new version starts.

## 0.3.0 (2026-12-03)

### New

- **Reading levels, seals and a tree.** Each chapter you read earns points. After a chapter a short line shows what you earned and how close the next level is. The first time, the app asks whether you want this at all: Yes, Quietly or No thanks. Your tree on Home grows with your level, and the new **Progress** tab in My Study shows chapters, books, days in the Word and your seals. There are 200 seals in 12 families, and a seal once earned is never taken away. Cards for a new level or seal wait until you finish the chapter, so reading is never interrupted. ([#9](https://github.com/Addison16/StudyBuddy-KJV/pull/9))
- **Practice rounds.** Four short games: Word match, Books in order, Finish the verse, and Where is it found. Each round is five questions, and every answer shows its verse. Questions come from the KJV text in the app and from your own memory verses. ([#9](https://github.com/Addison16/StudyBuddy-KJV/pull/9))
- **Group page.** An admin can set one shared reading goal for the server, such as "read the Gospels together this month". People join by choice, and only those who join see each other on the list. It is off until an admin turns it on. ([#9](https://github.com/Addison16/StudyBuddy-KJV/pull/9))
- **Reference notes you can switch between.** The study panel has a new Reference tab with a "Notes from" picker: the 1611 translators' margin notes, Scofield Reference Notes (1917), the Treasury of Scripture Knowledge, John Gill's Exposition and Matthew Henry's Concise Commentary. References inside notes are links. Settings, Offline can download a whole set for offline use, with a progress bar. ([#7](https://github.com/Addison16/StudyBuddy-KJV/pull/7))
- **Passwords are asked for twice.** First-run admin setup, joining, reset links and Settings all ask you to type a new password again, warn as soon as the two differ, and have a show-password button. A typo can no longer lock the admin out. ([#11](https://github.com/Addison16/StudyBuddy-KJV/pull/11))

### Better

- **The KJV text follows the 1769 Oxford edition.** All 31,102 verses were checked word for word against three independent sources. Every place where editions differ (146) was looked up in a scan of the 1769 Oxford folio, and the app now follows 1769 in all of them (44 were changed, such as *counseller* and *rasor*). The full report is in [docs/kjv-accuracy.md](docs/kjv-accuracy.md). ([#7](https://github.com/Addison16/StudyBuddy-KJV/pull/7), [#8](https://github.com/Addison16/StudyBuddy-KJV/pull/8))
- **Phone layout.** Pickers no longer turn into stretched blobs when they wrap, settings rows fit narrow screens, Admin, People shows cards instead of a sideways-scrolling table, and tab rows show when there are more tabs to scroll to. ([#6](https://github.com/Addison16/StudyBuddy-KJV/pull/6))
- README screenshots retaken with a sample church. ([#10](https://github.com/Addison16/StudyBuddy-KJV/pull/10))

### Fixed

- Building the Docker image yourself failed while downloading the Bible data. ([#8](https://github.com/Addison16/StudyBuddy-KJV/pull/8))

## 0.2.0 (2026-12-02)

- **Review board for shared teaching.** Shared studies and answers go live right away. Admins review them on a board and can take one down with a reason, which the author sees. ([#2](https://github.com/Addison16/StudyBuddy-KJV/pull/2))
- **Account management for admins**, including adding people directly and choosing how new accounts are made. ([#2](https://github.com/Addison16/StudyBuddy-KJV/pull/2))
- README with screenshots and setup steps. ([#3](https://github.com/Addison16/StudyBuddy-KJV/pull/3))
- **License changed** to [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0), with a NOTICE file and a contributor license agreement. Free for personal, church, charity, school and other noncommercial use. Version 0.1.0 stays under AGPL-3.0. ([#3](https://github.com/Addison16/StudyBuddy-KJV/pull/3), [#4](https://github.com/Addison16/StudyBuddy-KJV/pull/4), [#5](https://github.com/Addison16/StudyBuddy-KJV/pull/5))

## 0.1.0 (2026-12-02)

The first release: the KJV reader with highlights, notes and a study panel, 15 built-in studies with templates and a study builder, the top 20 hard questions, reading plans, memory verses, optional AI help, user accounts with first-run admin setup, and offline use, all in one Docker container. ([#1](https://github.com/Addison16/StudyBuddy-KJV/pull/1))
