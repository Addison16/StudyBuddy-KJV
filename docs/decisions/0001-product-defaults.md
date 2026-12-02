# 0001. Product defaults for the first build

Date: 2026-12-02. Status: accepted, open to change.

The build plan left six choices to the owner and suggested a default for each. The owner asked for the build to go ahead on the defaults, with changes to come later. Each one can be changed without rework.

| Choice | Decision | Where it lives |
|---|---|---|
| Teaching voice | Teach what Bible-believing churches broadly share. Where they disagree, add a "Where Christians differ" section that states each view fairly. | `content/`, see the [content guide](../content-guide.md) |
| Review | Every study and answer is labeled Draft until an admin marks it Reviewed. Shared studies and answers go up right away and are checked on a review board ([0003](0003-review-board-and-accounts.md)). | Admin buttons on each study and answer, and Admin, Review board; stored per server |
| Built-in content | The 15 studies and 20 questions listed in the plan. | `content/studies/`, `content/answers/` |
| Joining | By invite link only. Admins can switch to "Anyone, after I approve" or "Anyone, right away", and can add people themselves ([0003](0003-review-board-and-accounts.md)). | Admin, Server and Admin, People |
| Shared AI key | Allowed, but AI is off by default. A shared key has a daily limit per person (30). | Admin, AI |
| License | PolyForm Noncommercial 1.0.0 (changed from AGPL-3.0 at the owner's request on 2026-12-02): free for personal, church, charity, school and other noncommercial use; no commercial use. | `LICENSE` |
