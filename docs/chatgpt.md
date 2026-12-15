# ChatGPT inside Study Buddy

The floating chat button opens a conversation beside the KJV. You can read a verse, ask a question, open a reference in the answer and tap the button again to continue.

<img src="screenshots/phone-chat.jpg" width="300" alt="Study Buddy showing an example reply with links to John 3 and 1 Corinthians 15">

*This illustration uses a simulated model and reply.*

## Connect your own plan

Study Buddy uses [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) for personal, self-hosted installations. This preview depends on your plan, workspace, region and permissions. OpenAI determines which models are available. Anyone planning a paid or remotely managed service should follow OpenAI’s [hosted app guidance](https://developers.openai.com/siwc/token-sharing-open-source) first.

1. In **Admin → AI**, turn on **People bring their own key**. The shared mode also allows a personal connection. You can leave the server’s API key empty in personal mode.
2. Sign in to your own Study Buddy account on a computer and open **Settings → AI help**. Only use a server and administrator you trust. Anyone with access to that server or its backups may have access to stored data.
3. Follow the instructions below for your installation. Approve plan usage on OpenAI’s page. Your password stays with OpenAI.
4. Return to this same Study Buddy account on your phone. Refresh once if it was already open. Tap the floating chat button to choose an available model and ask a question.

### The app runs on this computer

Open `http://127.0.0.1:8080` using your published port, sign in there and select **Continue with ChatGPT**. Keep that browser open. If you normally use an HTTPS address or require secure cookies, use the next method instead.

### The app runs on Unraid, a NAS or another computer

OpenAI returns the browser to an address on the computer where you sign in. Study Buddy provides a small one-time helper for that step. It runs on your computer and listens only on `127.0.0.1`. Your NAS needs no extra inbound port.

1. On a computer with [Node.js 22 or later](https://nodejs.org/en/download), open the **HTTPS** address of your own Study Buddy server. In **Settings → AI help**, download the [sign-in helper](../apps/web/public/study-buddy-connect.mjs).
2. Open a terminal in the folder where you saved it and run `node study-buddy-connect.mjs`.
3. Enter the same HTTPS address. Open the link it prints in the browser profile where you signed in to Study Buddy. Keep the terminal open.
4. In Study Buddy, select **Continue with ChatGPT** or **Reconnect** beside your saved account. After approval, the helper redirects the browser back to your server and exits. The server verifies the single-use code and the original Study Buddy session. If the helper expires after ten minutes, run it again and use the new link.

No terminal, helper or additional sign-in is needed for everyday use on your phone while the connection remains valid. If approval is unavailable you can still use **Other AI options** to prepare a question for a separate chat.

## Study with the button

- **Move it** by dragging with a finger or mouse. With keyboard focus on the button, use the arrow keys or Home and End. **Settings → AI help** lets you reset its position or hide it on this device.
- **Add a passage** with the reference chip in chat, or select the verse in the reader and choose **Ask**. Review the reference before sending. Tap the chip to remove it. Open the verse links in the reply to check each claim.
- **Close** to keep your draft and allow a reply to finish. **Stop** cancels the current reply. **+** starts a new conversation. **History** reopens your saved Study Buddy conversations for the selected account and lets you delete them.
- **Manage usage** opens [ChatGPT settings](https://chatgpt.com/settings/usage). If your plan reaches a limit, Study Buddy displays the error. Switching to a separately billed provider takes an explicit choice.
- **Disconnect** ends the renewable session and clears the local connection credentials. If remote revocation fails, check ChatGPT settings. The local conversation history remains until you delete it. Delete unwanted conversations from History before disconnecting.

## Privacy and server setup

OpenAI receives the question, recent turns of the selected conversation, study instructions and any attached passage, word or practice question. The plan path excludes personal notes and imported commentary. Check anything you type or paste. Study Buddy stores new conversations in its database. Signing in does not import your existing ChatGPT chats, memories or files.

Use a persistent data volume. Keep your server secrets and backups private. Configure `PUBLIC_URL` to match the HTTPS origin you use if a reverse proxy terminates TLS. Allow outbound HTTPS to `auth.openai.com` and `api.openai.com`, and allow the proxy to stream responses without buffering. The client sends no password, access token or refresh token to the helper. Each account’s encrypted credentials and registration remain on the Study Buddy server.

[Sign-in protocol](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) · [Accounts and sessions](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions) · [Models and inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)
