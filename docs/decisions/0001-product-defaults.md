# 0001. Product defaults for the first build

Date: 2026-12-02. Status: accepted, open to change.

The build plan left six choices to the owner and suggested a default for each. The owner asked for the build to go ahead on the defaults, with changes to come later. Each one can be changed without rework.

| Choice | Decision | Where it lives |
|---|---|---|
| Teaching voice | Teach what Bible-believing churches broadly share. Where they disagree, add a "Where Christians differ" section that states each view fairly. | `content/`, see the [content guide](../content-guide.md) |
| Review | Every study and answer is labeled Draft until an admin marks it Reviewed. | Admin buttons on each study and answer; stored per server |
| Built-in content | The 15 studies and 20 questions listed in the plan. | `content/studies/`, `content/answers/` |
| Joining | By invite link only. Admins can switch to "Ask, then approve" or "Anyone". | Admin, Server |
| Shared AI key | Allowed, but AI is off by default. A shared key has a daily limit per person (30). | Admin, AI |
| License | AGPL-3.0, so changed versions that others use stay open. | `LICENSE` |
