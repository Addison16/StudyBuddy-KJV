# 0003. Shared teaching goes up first, and admins manage accounts

Date: 2026-12-02. Status: accepted, open to change.

The owner asked for two changes after the first build.

## Shared teaching

> Teaching content can go up automatically and the admin gets a board where they can review them and pull them if necessary. This makes it go from public back to private if the teaching doesn't seem right and also give a reason why so the creator of it gets a note as to why it got taken down.

| Before | Now |
|---|---|
| A setting (on by default) held shared studies as "waiting for approval" until an admin let them through. Trusted members skipped the wait. | Shared studies go up right away. The approval setting is gone. |
| The Approvals tab listed waiting studies. | **Admin, Review board** lists every shared study and every question added to Answers. What is live and not yet reviewed comes first. |
| An admin could only approve or decline. | An admin can mark an item reviewed, take it down with a reason, or put it back. |

How a take-down works:

- A study goes back to private. A question added to Answers is hidden from everyone but its author and admins.
- The reason is kept with the item, along with who took it down and when.
- The author gets a note on their Home page with the reason and a link, and sees the reason on the study or question itself. Nobody else sees the reason.
- When the author shares the study again, it goes back up and returns to the top of the board as not reviewed. When the author edits a question that was taken down, it goes back up the same way. In both cases the earlier reason stays on the board so the admin can see the history.
- Put back makes it live again and tells the author.

"Trusted" no longer affects studies. It now only lets a member add questions to Answers, and the People tab labels it "Can write answers".

## Accounts

> Also the user account should have the option to be made by users without approval or have the admin approve accounts before they can be used. They should also be able to manage user accounts and reset passwords where it will prompt the user to change them on the next login

The three ways to join already existed. They are now one setting, **New accounts** in Admin, Server: Anyone, right away; Anyone, after I approve; or Invite link only (still the default). People waiting for approval show at the top of Admin, People.

Admins can now also:

- **Add a person** with a name, username, optional email and role. The server makes a temporary password, such as `stone-coral-linen-robin-75`, for the admin to pass on.
- **Edit** a person's name, username or email.
- **Reset a password.** The person gets a temporary password, is signed out everywhere, and must choose a new password at their next sign-in.

How the forced change works:

- A flag on the account is set when an admin adds a person or resets a password.
- While it is set, the server refuses every request except reading the account, signing out, and changing the password, so the app cannot be used around it.
- The new password cannot be the temporary one. Choosing it clears the flag. A reset link also clears it.
- An admin cannot reset their own password this way. They change it in Settings, or use `reset-admin` if locked out.

Reset links still work as before, for admins who would rather not handle a password.

## Not done

- No email. Notes appear in the app only. Passing on a temporary password is up to the admin.
- No bulk actions on the board or the People tab.
