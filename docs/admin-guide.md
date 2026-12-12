# Admin guide

This guide is for the person who runs a Study Buddy server. Commands assume you are in the folder you cloned and are using Docker Compose with the included `compose.yaml`, where the service is called `study-buddy`.

## Install

```sh
git clone https://github.com/Addison16/StudyBuddy-KJV.git
cd StudyBuddy-KJV
docker compose up -d --build
```

The first build downloads the KJV, Strong's dictionaries and cross references (about 20 MB) and checks every study and answer against the KJV. Then open `http://<this-computer>:8080`.

Everything the server keeps lives in one Docker volume mounted at `/data`:

| Path | What it is |
|---|---|
| `/data/app.db` | The database: accounts, notes, highlights, studies, settings |
| `/data/secret.key` | The key that encrypts saved AI keys. Without it, saved AI keys cannot be read. |
| `/data/uploads/` | Pictures, PDFs and imported study files |
| `/data/backups/` | Nightly copies of the database |

## First-time setup

The first person to open the app sees the setup screens:

1. **Your account.** This person becomes the admin.
2. **Your server.** A name, such as "Grace Church Study", and who can join.
3. **AI help.** Leave it off, or choose a service now. You can change this later in Admin.

After setup the setup screens are gone for good. Anyone else who opens the app sees the sign-in page.

## Settings

Admins see an **Admin** item in the menu, with these tabs.

**People.** Everyone with an account, and anyone waiting to be let in.

- **Waiting for you to let them in.** When new accounts need your approval, people who signed up show here. Choose **Let in** or **Decline**. They cannot sign in until you let them in.
- **Add a person.** Enter a name and username (and an email if you like), choose Member or Admin, and Study Buddy makes a temporary password for you to give them privately. They choose their own the first time they sign in.
- **Edit.** Change someone's name, username or email.
- **Role** and **Can write answers.** Make someone an admin, or let a member add questions to Answers. Admins can always write answers.
- **Account.** Set an account to Active or Disabled. A disabled account is signed out and cannot sign in.
- **Reset password.** Gives the person a temporary password, signs them out on every device, and makes them choose a new password the next time they sign in. Nothing else in the app opens until they do. The People list shows "New password needed" until then.
- **Reset link.** A link that works for 48 hours, where the person chooses a new password themselves. Use it when you would rather not handle a password at all.
- **Delete.** Removes the account and everything it holds. This cannot be undone.

**Invites.** Joining is by invite only by default. Create an invite link, choose how long it works and how many times it can be used, and send it however you like. Delete a link to stop it working.

**Review board.** Everything people have shared with the server: studies shared with everyone, and questions added to Answers. Shared teaching goes up right away, and the board is where you check it afterwards.

- **Needs a look** lists what is live and not yet marked reviewed, newest first. **Everything shared** lists all of it. **Taken down** lists what you have pulled.
- **Mark reviewed** labels it Reviewed once you or someone you trust has read it.
- **Take down** asks for a reason, then makes a study private again (or hides an answer) and sends the author a note with your reason. The author sees the note on their Home page and on the study itself, so they can fix it.
- **Put back** shares it again and tells the author.

When an author changes and shares a study again, it goes back up and returns to **Needs a look**. The board keeps the earlier reason so you can see what happened before. When an author edits a question that was taken down, it goes back up the same way.

**Group.** The group page, off by default. It can be on only while **Levels and achievements** is on under Server.

- **Group page.** When it is on, each person chooses whether to join. People who joined see each other's name, level, stage and chapters read this week, sorted by name, with no ranking. Everyone else sees the goal and how many have joined. You see the total and how many have joined, never a name.
- **Shared goal.** A number of chapters, with a start day and an optional end day. The tab suggests round numbers for the size of your group, such as the four Gospels once each. Every chapter a joined person reads or hears in the app counts once a day; chapters marked by hand do not. The total never drops when someone leaves or clears their reading history, and leaving and joining again adds nothing.
- A person who turns their own levels and achievements Off leaves the group page; the app tells them first.
- **Change** edits the open goal. Changing its start day starts the count again from that day. **Start a new goal** closes the open one and starts every count from nothing. **End this goal now** closes it and keeps the list of who joined.
- When the total meets the goal, everyone joined at that moment with a chapter counted earns the **With one accord** seal.

**AI.** Choose one of three modes:

| Mode | What happens |
|---|---|
| Off (the default) | No AI features appear. |
| People bring their own key | Each person connects their own account in Settings. OpenRouter connects with one button; other services take a pasted key. Usage is billed to them. |
| One shared key | Everyone uses a connection you set up, up to the daily limit per person (30 by default). Usage is billed to you. |

The usage list shows how many questions each person asked, never what they asked. Keys are stored encrypted with `/data/secret.key` and are never sent back to the browser.

OpenRouter's one-button sign-in returns to the address the browser used, so it works without extra settings. Behind a reverse proxy, set `PUBLIC_URL`.

**Server.** Server name, welcome message, the largest upload (25 MB by default), storage per person (500 MB by default), **Levels and achievements** (on by default; see below), and **New accounts**:

| Choice | What happens |
|---|---|
| Anyone, right away | People sign up on the sign-in page and can use the app at once. Best for a private network you trust. |
| Anyone, after I approve | People sign up and wait on the People tab until you let them in. |
| Invite link only (the default) | Only people with an invite link can make an account. |

An invite link always works, whichever you choose, and you can add a person yourself under People.

**Storage and backups.** Check the latest successful database backup, the configured time and retention, and space used. You can also create and download a database snapshot here. Include uploads and the matching key in a separate volume backup.

**Activity.** A log of sign-ins, setting changes, approvals, password resets, take-downs and backups.

### Levels and achievements

Reading earns points: one for each verse of a chapter read or heard in the app, plus points for study sessions, memory verses and practice rounds. Points make levels, a tree on each person's Home page grows with them, and there are 200 seals to earn. Each person chooses **On**, **Quiet** or **Off** for themselves under Settings, Levels, and can clear their own reading history there. Everything is worked out on each person's device from their own synced reading log; no one else sees it unless they join the group page.

Turning **Levels and achievements** off under Server hides it for everyone and closes the group page. Reading still marks chapters read and ticks reading plan days. Turning it back on brings everything up to date. See [decision 0004](decisions/0004-levels.md) for how points are counted.

### Marking content as reviewed

Every built-in study and answer starts as **Draft**. An admin can open one and choose **Mark as reviewed** once someone has read it. The label then reads Reviewed, with who marked it and when. You can set it back to Draft at any time. Studies people write start as Draft too, and shared ones also show on the Review board.

## Environment variables

Set these in `compose.yaml` under `environment:`.

| Variable | Default | What it does |
|---|---|---|
| `PUBLIC_URL` | empty | The address people use, such as `https://study.example.org`. Used in invite and reset links. Set it when a proxy sits in front. |
| `SMTP_URL` | empty | Turns on email, together with `PUBLIC_URL`. An SMTP account, such as `smtps://user:password@smtp.example.com:465` (or `smtp://...:587`). See Email below. |
| `SMTP_FROM` | `Study Buddy <no-reply@your-domain>` | The sender, such as `Grace Church Bible <bible@example.org>`. |
| `TRUST_PROXY` | `false` | Set to `true` behind Caddy or another reverse proxy, so sign-in limits see real addresses and cookies are marked secure. |
| `TZ` | `America/Chicago` in compose | The time zone for nightly backups. |
| `BACKUP_HOUR` | `3` | The hour (0 to 23, server time) for the nightly backup. |
| `BACKUP_KEEP_DAYS` | `14` | How many days of nightly backups to keep. Backups made by hand are kept until you delete them. |
| `PORT` | `8080` | The port inside the container. |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error`. |
| `DATA_DIR` | `/data` | Where the database and uploads live. |

## Email

Email is off unless you set `SMTP_URL`. Any SMTP account works: your mail provider's, or a sending service such as Postmark, Mailgun, Amazon SES or Brevo (their docs give the host, port and password to use). Set `PUBLIC_URL` too: email stays off without it, because the links in emails (reset links above all) are built from it and never from the address a request claims to come from. After a restart, **Admin, Server** shows that email is on, with a button to send yourself a test.

With email on, and only then:

- **Forgot your password?** on the sign-in page emails a reset link that works for 2 hours. It answers the same whether or not an account exists, so it cannot be used to find out who has one.
- **Invites** can be emailed from Admin, Invites, with a note from you.
- **Email reset link** on Admin, People sends a 48-hour reset link to a person who has an email address.
- **Reading reminders** can be turned on by each person in Settings, Account. They get one short email, after the hour they choose, on days they have not read. Every reminder has a link that turns them off without signing in.

Study Buddy sends nothing else, and nothing to anyone who has not given an email address.

## HTTPS

Phones only keep the app offline and add it to the Home Screen when it is served over HTTPS (or from `localhost`). For a server on the internet, use the included Caddy setup, which gets a certificate automatically:

1. Point a domain at the machine and open ports 80 and 443.
2. Put the domain in `docker/Caddyfile` in place of `study.example.org`.
3. In `compose.yaml`, set `PUBLIC_URL` to `https://your-domain`.
4. Start both:

   ```sh
   docker compose -f compose.yaml -f docker/compose.caddy.yaml up -d --build
   ```

The Caddy file sets `TRUST_PROXY` to `true` and stops publishing port 8080, so the app is only reached through Caddy.

For a home network without a domain, the app works in any browser at `http://<this-computer>:8080`. Offline use and installing to the Home Screen need HTTPS.

## Backups

A copy of the database is written to `/data/backups/` every night at `BACKUP_HOUR` and kept for `BACKUP_KEEP_DAYS` days. You can make one any time, and download any of them, from **Admin, Storage and backups**.

The database backup does not include uploads or `secret.key`. To keep everything, also back up the whole volume now and then:

```sh
docker run --rm -v studybuddy-kjv_study-buddy-data:/data -v "$PWD":/out busybox \
  tar czf /out/study-buddy-data.tgz -C /data .
```

(`docker volume ls` shows the exact volume name. It starts with the name of the folder you cloned into.)

## Restore a backup

1. Stop the app: `docker compose stop study-buddy`
2. If the backup was downloaded, copy it in: `docker compose cp ./app-manual-2026-12-02T03-00-00.db study-buddy:/data/backups/`
3. Put it in place, keeping the current database aside:

   ```sh
   docker compose run --rm --no-deps --entrypoint sh study-buddy -c \
     'cd /data && mv app.db app.db.before-restore && rm -f app.db-wal app.db-shm && cp backups/NAME.db app.db'
   ```

4. Start the app: `docker compose start study-buddy`

Before relying on a backup, restore it on a separate instance with a fresh volume and a private address. Use the same app version. Check the restored account, a known note and an uploaded file. Keep the test server separate from readers' devices.

When people's devices reconnect, they notice the restore, take the restored data, and send back anything newer that they still hold, such as a note written after the backup was made. Something deleted after the backup comes back.

## Forgotten admin password

There is no email on the server, so a locked-out admin gets a reset link from the command line:

```sh
docker compose exec study-buddy node apps/server/dist/server.mjs reset-admin
```

It prints a link that works for two hours. Open it and choose a new password. For anyone else, an admin can reset their password or make a reset link under **Admin, People**.

## Update

```sh
git pull
docker compose up -d --build
```

The database is upgraded in place when the new version starts. A backup before updating is a good habit.

You can instead run `docker compose pull && docker compose up -d` to use the prebuilt image, `ghcr.io/addison16/studybuddy-kjv`, which is published for every change to `main` and every release.

## Health check

`GET /healthz` returns `{"ok":true,"version":"..."}`. The Docker image uses it to report health.
