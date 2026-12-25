# ChatGPT inside Study Buddy

The floating chat button opens a conversation beside the KJV. You can read a verse, ask a question, open a reference in the answer and tap the button again to continue.

<img src="screenshots/phone-chat.jpg" width="300" alt="Study Buddy showing an example reply with links to John 3 and 1 Corinthians 15">

*This illustration uses a simulated model and reply.*

## Connect your own plan

Study Buddy uses [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) for personal, self-hosted installations. This preview depends on your plan, workspace, region and permissions. OpenAI determines which models are available. Anyone planning a paid or remotely managed service should follow OpenAI’s [hosted app guidance](https://developers.openai.com/siwc/token-sharing-open-source) first.

1. In **Admin → AI**, choose **People bring their own key** or shared mode. Each reader connects a personal account. You can leave the server key empty in personal mode.
2. Open **Your account → AI connections** or **Settings → AI help**. The same page is available through **Ask**. Choose the sign-in option offered for your installation below. Only use a server and administrator you trust. Anyone with access to the server or its backups may have access to stored data.
3. Approve plan usage on OpenAI’s page. Your password stays with OpenAI. If you approved sign-in alone, choose **Enable plan** when available.
4. Come back to the same Study Buddy account. Tap **Open chat** or **Ask**. Anyone with access to your signed-in Study Buddy account can use that connection.

### My server offers Continue with ChatGPT over HTTPS

Choose **Continue with ChatGPT**. Finish in the browser where you started. If a home-screen app opens a browser with a different login, start in that browser with the same Study Buddy account. Once linked, return to the app.

**Server owners** can enable this route only with a [registered public client](https://developers.openai.com/siwc/request-client-id) specifically approved by OpenAI for [plan usage](https://developers.openai.com/siwc/quickstart) with an HTTPS redirect and the direct Responses scopes. A regular identity-only registration or API key cannot authorize plan use. Leave `CHATGPT_PLAN_CLIENT_ID` unset on standard self-hosted installations.

- Under **Other ways to connect**, admins can expand **How to enable direct sign-in on this site** and copy the exact return address. Public DNS and TLS make the site reachable. OpenAI also needs to accept the client and its return address.
- Set `PUBLIC_URL` to the exact HTTPS origin readers use, for example `https://study.example.org`. Use no path, query, fragment or credentials.
- Register that origin followed by `/api/v1/ai/chatgpt/callback` with OpenAI. Configure `CHATGPT_PLAN_CLIENT_ID` with the approved **public** client ID and restart the server. This path uses PKCE without a client secret. Keep OAuth query strings out of reverse proxy logs.
- Sign in from that address. The callback checks the original session, single-use state, registration, PKCE, identity and plan grants. The browser returns to settings with a result. Existing accounts retain their original sign-in method.

### The app runs on this computer

Open `http://127.0.0.1:8080` using your published port, sign in there and select **Continue with ChatGPT**. Keep that browser open. If you normally use an HTTPS address or require secure cookies, use the next method instead.

### The app runs on Unraid, a NAS or another computer

This works on a phone or a computer. There is nothing to install.

1. Choose **Continue with ChatGPT**. OpenAI's page opens in a new tab. Approve plan usage there.
2. The last page says it can't be reached. That is expected: OpenAI only returns to `127.0.0.1`, which is your own device, and Study Buddy runs on another one. Copy that page's whole address. It starts with `127.0.0.1:1455/auth/callback`.
3. Go back to Study Buddy and paste it. The connection finishes by itself.

Paste within ten minutes, in the same Study Buddy sign-in where you started. The address holds a single-use code that only works together with a secret your server keeps, so it can't connect anyone else's account. Still, paste it only into your own Study Buddy.

On a home network, a plain `http://` address such as `http://tower:8080` or `http://192.168.1.20:8080` works. From outside your home, use HTTPS or a private VPN such as Tailscale. Plain HTTP is not encrypted, so other people on the same network could read what you send, including your Study Buddy password.

#### Without copying an address

A small one-time helper can catch the return for you. It runs on your computer, listens only on `127.0.0.1`, and needs an HTTPS Study Buddy address. Find it under **Other ways to connect**.

**On your phone**, choose **Other ways to connect**. Use **Share setup link** or **Copy setup link** to open the same settings page on your computer. The link contains only the site address and settings path. Sign in to the same Study Buddy account on both devices.

#### Windows with the Docker version

1. On your PC, open **AI connections → Other ways to connect**. Choose **Download for Windows** and **Copy server address**.
2. Open `study-buddy-connect.exe`, paste your own HTTPS server address and press Enter. Keep the helper open. It starts your default browser and shows a link in case the browser does not open.
3. Check the site address. Choose **Continue with ChatGPT** and approve plan access with OpenAI. The browser returns to Study Buddy automatically. Go back to your phone to start chatting.

The [Windows helper](../tools/connect) is built from source when Docker builds the image. It is an unsigned x64 application. If your computer blocks it, use the Node.js steps below. Enter only your own server address in the helper. It accepts one browser return, then exits. It also stops after ten minutes.

#### Node.js on a computer

1. On a computer with [Node.js 22 or later](https://nodejs.org/en/download), open the **HTTPS** address of your own Study Buddy server. In **Your account → AI connections → Other ways to connect**, download the [sign-in helper](../apps/web/public/study-buddy-connect.mjs).
2. Choose **Copy command** in the setup steps. Check that it names your server and run it in a terminal in the download folder. Alternatively, run `node study-buddy-connect.mjs` and enter the HTTPS address when prompted.
3. Open the link it prints in the browser profile where you signed in to Study Buddy. Keep the terminal open.
4. In Study Buddy, select **Continue with ChatGPT** or **Reconnect** beside your saved account. After approval, the helper redirects the browser back to your server and exits. The server verifies the single-use code and the original Study Buddy session. If the helper expires after ten minutes, run it again and use the new link.

While **Other ways to connect** is open, your phone checks for approval for ten minutes. You can also tap **Check connection**. After that, everyday use on your phone needs no helper while the connection remains valid. [OpenAI’s self-hosting guide](https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms) explains why an ordinary remote installation needs the local browser callback.

## Other AI connections

- **OpenRouter** supports sign-in from the app. Approve using your OpenRouter account and credits. The installed app uses a [one-time code](https://openrouter.ai/docs/guides/overview/auth/oauth) by default so the approval can finish in a different browser. Bring that code back to the original Study Buddy tab within ten minutes. If the tab reloads, the pending sign-in can resume when session storage is available. Enter the code again if needed. Study Buddy never saves the code in browser storage. A regular browser can redirect straight back.
- **API key** lets you open the provider’s own console and connect a personal key. API billing is separate from consumer chat subscriptions. Never enter account passwords or session cookies. **Local** connects to Ollama or LM Studio at an address the server can reach.
- **Open a separate chat** prepares a question for your own ChatGPT, Claude or Grok window. Those links never sign the reader in or enable the dot.

## Study with the button

The dot appears when you’re online with an active ChatGPT plan or a personal connection with a saved key. It opens the active plan first, otherwise Ask with the first personal key selected. You can see the provider before sending. Shared connections and keyless local models stay available through **Ask**.

The **Floating chat dot** switch in **Your account → AI connections** belongs to this reader on this device. Turning it off keeps the account connected. Reconnecting and resetting the position preserve your choice. Use **Ask** or **Open chat** while it is hidden.

These features work with ChatGPT. Chats with your other connections in **Ask** are saved, linked and stopped the same way, and each connection keeps its own list.

- **Move it** by dragging with a finger or mouse. With keyboard focus on the button, use the arrow keys or Home and End. **Settings → AI help** lets you reset its position or hide it on this device.
- **Add a passage** with the reference chip in chat, or select the verse in the reader and choose **Ask**. Review the reference before sending. Tap the chip to remove it. Open the verse links in the reply to check each claim.
- **Close** the chat, the app or the phone at any time. The server finishes the reply and saves it, and the chat opens where you left it. **Stop** cancels the current reply.
- **New chat** stays at the top as you scroll. Tap it to clear the draft, attached passage and study excerpts and focus a blank question on the same connection. Tap the history icon beside it to reopen or delete a saved conversation.
- **Follow a link** in a reply. References such as John 3:16, 18 and a later “verse 17” open in the reader, and studies and answers open on their own pages. **Back to chat** returns you to the reply.
- **Sees John 3** shows that the chat knows which chapter, study or answer is open. Tap it to stop sharing the page.
- **Use my notes** lets the chat use the notes, highlights, bookmarks, follow-ups, memory verses and study answers that fit a question. It asks once. Change it under **KJV · Standard**. Prayers are never sent.
- **Manage usage** opens [ChatGPT settings](https://chatgpt.com/settings/usage). If your plan reaches a limit, Study Buddy displays the error. Switching to a separately billed provider takes an explicit choice.
- **Disconnect** ends the renewable session and clears the local connection credentials. If remote revocation fails, check ChatGPT settings. The local conversation history remains until you delete it. Delete unwanted conversations from History before disconnecting.

## Privacy and server setup

OpenAI receives the question, recent turns of the selected conversation, study instructions and relevant KJV passages, selected study resources, words or practice questions. It also receives the page you have open, unless you turn that off. Your notes, highlights and study answers are included only after you choose **Use my notes**, and only the parts that fit the question. Prayers, other people’s private notes and private Reference imports stay excluded. You can explicitly attach an excerpt or correction from the separate [study controls](ai-study.md). Research makes a second request to the same model with the draft and evidence. Check anything you type or paste. Study Buddy stores new conversations in its database. Signing in does not import your existing ChatGPT chats, memories or files.

Use a persistent data volume. Keep your server secrets and backups private. Configure `PUBLIC_URL` to match the HTTPS origin you use if a reverse proxy terminates TLS. Allow outbound HTTPS to `auth.openai.com` and `api.openai.com`, and allow the proxy to stream responses without buffering. The client sends no password, access token or refresh token to the helper. Each account’s encrypted credentials and registration remain on the Study Buddy server.

[Sign-in protocol](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) · [Accounts and sessions](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions) · [Models and inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)
