# KJV study in Ask

Select a passage and tap **Ask**, or open the chat dot. Choose a connected provider, then tap the line beginning **KJV · Standard**. No new account, database migration, training run or model download is required. Existing AI settings and usage limits still apply.

| Study depth | What happens before the answer appears |
| --- | --- |
| Standard | The server finds references, phrases or topics in its KJV library, along with the page you have open and any studies or answers that fit. It inserts requested verses and checks quoted words against adjacent references. |
| Deep Study | Adds surrounding verses, a book introduction, related passages, Strong’s data when available and selected commentary on the first passage. |
| Research | Adds a separate review request to the same account and model. It supplies passages cited in the draft and asks the model to challenge its conclusions, identify missing evidence and correct the answer. |

Research can cost more and take longer. The shared daily limit counts one question, with usage from both completed passes combined. If the first answer is refused or cut short, the review is skipped. Progress messages appear while the app holds the draft for checking. The server saves the displayed answer and its report. A failed review can still consume provider usage.

Choose **Scripture first**, **Dispensational** or **Compare views**. These change how the model explains a passage. The KJV text stays the same. Tap the report under an answer to open the passages supplied by Study Buddy. A quotation inserted by the app comes directly from the KJV. Each insertion supports up to five verses. Long selections and chapters may be shortened.

## What the checks mean

- For a phrase of 5 to 32 words, search may offer a passage with a single letter difference if there is no exact hit. It flags the difference. Quotation checks still require the actual KJV words.
- A **matched phrase** has the same consecutive whole words as its cited KJV passage. Capitalization, spacing, punctuation and verse numbers in the right places can vary. Ask uses the capitalization and wording from the reader. A spelling change or skipped words inside the phrase count as a mismatch.
- When a quotation differs from a clear citation, Ask replaces it with the full cited KJV text. Expand the report under the answer to see which passages it corrected. Each correction counts toward the limit of 12 insertions per reply, each up to five verses. If the references conflict, the text is unavailable or a limit prevents correction, check the passage in the reader.
- The check covers recognizable quotations near references. It can miss unmarked paraphrases or unusual formatting. The AI’s explanation still needs to be read alongside the passage.
- A real reference or matching excerpt can still support a mistaken conclusion. For example, compare Job 4:7 with Job 42:7 and identify the speaker. A second pass uses the same model and can repeat the same error.
- Research can use built-in study aids, including labeled drafts and their historical sources. It does not search the live web. Check primary records independently.
- The topical index, dictionaries, commentary, study outlines, user corrections and noncanonical books are study aids. None replaces Scripture.
- External chats opened through **Copy prompt** operate separately. Paste the reply into **Check a reply against the KJV** for a local check of recognized quotations and references. This check flags mismatches and leaves the pasted reply unchanged.

## Books and corrections

1. In Deep Study or Research, check the commentary sources you want to compare. Enable Scofield in Settings first. Coverage varies by verse. Study Buddy reports missing entries and source cautions.
2. For your own material, open **Books and Workshop imports**. Import only material you may use and share with your chosen provider. Unlocked text PDFs, EPUB, DOCX, plain text, Markdown, verse-indexed CSV, TSV and JSON, and KJV Workshop JSONL exports are supported. Choose the reviewed JSONL export from Workshop. It preserves question, answer and source details and discards system messages. A scan needs OCR. Files are limited to 16 MB and 20,000 excerpts. Keep a separate original.
3. Select a book and search for a verse or phrase. Read the excerpt and choose **Attach once**. For a correction, open **Saved corrections**, save a topic and observation, then attach it on questions where it applies. To reuse a correction on every turn, check **Include in each question** on the attached correction. This resets when you close the chat or change connections. Review the attachment count before sending. You can remove an attachment or delete a saved source.
4. This library belongs to the signed-in reader in this browser. Clearing site data can erase it. Each question accepts up to three explicitly selected excerpts. The server sends those excerpts to the chosen provider, including during review. An answer may repeat them and be saved or included in later conversation history. Removing a local item does not remove existing replies. Start a fresh conversation when changing topics.
5. Existing private Reference imports remain isolated. To study permitted notes from a purchased work such as a Ruckman reference Bible, use a permitted export here separately. Your notes in Study Buddy are used only after you turn on **Use my notes and highlights**.

## Reproduce the benchmark

From the repository root after `pnpm install --frozen-lockfile` and `pnpm data`, run the following commands. The first checks retrieval without an AI connection. The second sends 100 public study questions to a local OpenAI-compatible server. Research can make up to 200 model requests.

```sh
node --import tsx apps/server/bench/study.ts > retrieval.jsonl
STUDY_URL=http://127.0.0.1:11434/v1 STUDY_MODEL=your-local-model STUDY_DEPTH=deep node --import tsx apps/server/bench/study.ts > deep.jsonl
```

Compare `standard`, `deep` and `research` using the same model. The benchmark includes a phrase from each of 66 books, 20 topical questions and 14 context and interpretation questions. It reports whether the expected verse reached the model and whether the answer cited it. Some questions have multiple valid references. Review the written answers for context, unsupported claims and whether the model separates interpretation from Scripture. Score each from 0 (material error) to 2 (well supported), giving 1 for a partial answer.
