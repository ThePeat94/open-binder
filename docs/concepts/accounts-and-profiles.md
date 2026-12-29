# Concept: accounts and profiles

As of 24 December 2026. Two things are decided: the app is for a circle of friends with invitations, and it runs on its
own server. Running it on a server without accounts is built ([guide](../server.md)). Accounts and profiles are not.

**Changed on 29 December 2026:** the backend first moves to Go and PostgreSQL ([concept](go-backend.md)). This replaces
the choice of SQLite below, and libraries for JavaScript are out. Everything else still applies.

## Summary

- **Goal:** Several people use the same server. Everyone has their own collection and decks and, if they want, a profile
  that others can see.
- **First for a circle of friends**, with an invitation link. The same design will also work for an open site later.
- **Sign-in with a passkey** (fingerprint or face), without a password. An email address is optional and only helps when
  the phone and the recovery codes are gone.
- **Everything is private at first.** Nobody else ever sees the value of a collection, unless its owner allows it.
- **Without an invitation you see nothing**, not even the search. Only an open site (stage 2) needs the search, sets and
  public profiles without an account. That is how I read the fan content policy of Wizards.
- **SQLite stays.** A small server is enough, and the app does not get a second database.
- **At home everything stays as it is today:** `npm start` and `npm run phone` need no account.

## Who is it for?

| Stage                | Who                               | What is added                                                 |
| -------------------- | --------------------------------- | ------------------------------------------------------------- |
| 0. Today             | one person, their own computer    | nothing                                                       |
| 1. Circle of friends | about 2 to 50, only by invitation | server with a domain, accounts, profiles, friends, trade list |
| 2. Open to everyone  | anyone                            | open registration, reporting, legal notice, more protection   |

Recommendation: build stage 1. This is where the real benefit comes from (“Who has the card I am missing?”), without the
work that abuse, moderation and support bring.

## What you can do with it

1. **Join:** open the invitation link, choose a name, use your fingerprint. Then save eight recovery codes.
2. **Profile:** name, handle (`/u/handle`), a short text, favorite colors, a card as the picture, shared decks and
   collections.
3. **Share:** per deck and per collection: private, friends, anyone with the link, public.
4. **Friends:** send a request and accept it. Only then do you see what is shared with friends.
5. **Trade:** mark a collection as “for trade”. If a deck lacks a card, the app shows which friend would give it away.
   The list of missing cards already exists and only has to be compared with the trade collections.
6. **Shared collection:** several people look after the same box, for example in a shared flat.

Left out on purpose: chat, payments, a marketplace, comments. They bring moderation and liability and do little for the
purpose of the app.

## Rules from outside

| Rule                                                                                                                                                           | Consequence for the concept                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [Wizards](https://company.wizards.com/en/legal/fancontentpolicy): fan content has to be freely accessible, without payment, subscription or email registration | search and public pages without an account, accounts without an email, no paid features |
| [Scryfall](https://scryfall.com/docs/api): no paywall in front of the data, and do more than pass it on                                                        | as above, and still load the card data once a day as a whole                            |
| Scryfall: do not cut off the artist's name and the copyright on card pictures                                                                                  | the profile picture shows the whole card, or the crop with the name of the artist       |
| GDPR, as soon as other people use the server                                                                                                                   | export, deletion, privacy policy, server in the EU                                      |

This is my reading and not legal advice. Before stage 2, the rules should be checked again in the original.

## Data

The database already has two kinds of data. Only the second one needs an owner.

- **Common:** cards, prices, picture fingerprints. Once per server, the same for everyone.
- **Personal:** collections, entries, tags, decks.

```mermaid
erDiagram
  users ||--o{ passkeys : "signs in with"
  users ||--o{ sessions : "is signed in on"
  users ||--o{ recovery_codes : "comes back with"
  users ||--o{ friendships : "knows"
  users ||--o{ collections : "owns"
  users ||--o{ decks : "owns"
  users ||--o{ tags : "assigns"
  collections ||--o{ collection_members : "shared with"
  collections ||--o{ entries : "contains"
  decks ||--o{ deck_cards : "contains"
```

| Table                | Fields                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| `users`              | `id`, `handle` (unique), `name`, `bio`, `colors`, `avatar_card_id`, `visibility`, `role`, `created_at` |
| `passkeys`           | `id`, `user_id`, `public_key`, `counter`, `device_name`, `last_used_at`                                |
| `sessions`           | `token_hash`, `user_id`, `device_name`, `created_at`, `last_seen_at`, `expires_at`                     |
| `recovery_codes`     | `user_id`, `code_hash`, `used_at`                                                                      |
| `invites`            | `token_hash`, `created_by`, `expires_at`, `used_by`                                                    |
| `friendships`        | `user_id`, `friend_id`, `state` (requested, accepted)                                                  |
| `collection_members` | `collection_id`, `user_id`, `role` (change, view only)                                                 |

Changes to existing tables:

- `collections`, `decks` and `tags` get a `user_id`, the first two also get `visibility`. `collections` gets
  `for_trade`.
- Names of collections and tags are then unique per person and no longer on the whole server.
- The views `owned_prints` and `owned_cards` count all cards in the database today. They have to count per person, or
  “Owned” shows the cards of everyone. This is the most delicate part of the change.

## Sign-in

| Option                       | For                                                    | Against                                                       |
| ---------------------------- | ------------------------------------------------------ | ------------------------------------------------------------- |
| **Passkey** (recommendation) | nothing to remember, nothing to steal, no email needed | needs a domain, does not work with an IP address              |
| Link by email                | everyone knows it                                      | needs email delivery and stores personal data                 |
| Password                     | works everywhere                                       | resets, weak and stolen passwords cause work                  |
| Google, Discord              | one click                                              | another company sees every sign-in, the account depends on it |
| Ready-made service           | little code of your own                                | running costs, user data with third parties                   |

- **Invitation:** Each link is for one person, works once and for seven days. A shared link for everyone could be
  forwarded, and you could no longer shut out individual people.
- **Lost device:** a second passkey or one of the eight recovery codes. Without either, the operator of the server can
  create a new invitation link for the account. This applies to stage 1.
- **Email, optional:** a field in the profile to get back into the account. It only counts after a click in the
  confirmation email, nobody else sees it, and nothing is locked without it. It is a separate step after the passkeys,
  because it needs email delivery.
- **Session:** a random key in an `HttpOnly` cookie. The database only holds its hash. Valid for 30 days after the last
  use. The profile lists the devices, and each of them can be signed out.
- **Technology:** a proven library for passkeys (SimpleWebAuthn), sessions and permissions in the app's own code.
  [Better Auth](https://better-auth.com/docs/plugins/passkey) uses the same library for passkeys. It is worth using if
  email or Discord sign-in is added later. Before that, check whether it works without an email address and with
  `node:sqlite`.
- **At home**, today's access key from the QR code stays. Technically there is a single account that nobody sees.

## Who may see what?

|                                | Me  | Friends                    | Anyone with the link | Everyone  |
| ------------------------------ | --- | -------------------------- | -------------------- | --------- |
| Name, handle, picture          | yes | yes                        | yes                  | if public |
| Deck                           | yes | if shared                  | if shared            | if public |
| Collection, cards and quantity | yes | if shared                  | if shared            | if public |
| Trade list                     | yes | yes                        | if shared            | if public |
| **Value, price history**       | yes | only if allowed separately | never                | never     |
| Tags                           | yes | never                      | never                | never     |

The value has its own protection: if you show in public that you have cards worth several thousand euros at home, you
make yourself a target. With a public collection the value cannot be hidden completely, because anyone can look up the
prices. The app should point this out when you share.

**Implementation:** Every query for personal data requires the person as a parameter. A test calls every address of the
API with two accounts and fails if the second one sees something private of the first. New addresses without this test
do not pass the checks. For other people's data, the server answers with 404 instead of 403, so that nobody learns what
exists.

## API

The existing addresses stay and always mean the person who is signed in.

| Address                                        | Purpose                                          |
| ---------------------------------------------- | ------------------------------------------------ |
| `POST /api/auth/register`, `/login`, `/logout` | create a passkey, sign in, sign out              |
| `POST /api/auth/recover`                       | sign in with a recovery code                     |
| `GET`, `PATCH`, `DELETE /api/me`               | read and change your profile, delete the account |
| `GET`, `DELETE /api/me/sessions`               | view devices and sign them out                   |
| `GET /api/me/export`                           | everything as a file                             |
| `GET /api/users/:handle`                       | profile, as much as allowed                      |
| `GET`, `POST`, `DELETE /api/friends`           | friends and requests                             |
| `GET /api/decks/:id/offers`                    | which friends give away missing cards            |
| `POST /api/invites`                            | invitation link                                  |

## Server and database

| Option                               | For                                            | Against                                                     |
| ------------------------------------ | ---------------------------------------------- | ----------------------------------------------------------- |
| **One SQLite file** (recommendation) | smallest change, nothing to operate, fast      | only one server, only one person writes at a time           |
| One SQLite file per person           | data is separate by itself                     | friends and trades would need queries across many files     |
| PostgreSQL                           | several servers, many writers at the same time | rewrite all database functions, one more service to operate |

- **Operation:** a small server in the EU with its own domain, behind nginx with Let's Encrypt. This also removes the
  need for the certificate on the phone, and the installed app works everywhere, not only in your own Wi-Fi.
- **SQLite** switched to WAL mode, so that reading and writing do not block each other.
- **Backup:** every night a copy of the personal data to a second place, and a practice restore once a month. The backup
  does not need the cards and fingerprints, because they can be loaded again.
- **Scanner:** Today the server looks for the matching fingerprint for every camera image. That is several requests per
  second for each phone. All 62,731 fingerprints together are only 2 MB. It would be better if the phone loaded them
  once and searched by itself. Scanning would then cost the server almost nothing.

**Switch to PostgreSQL only** when a second server is needed or writing has to wait measurably.

## Security and privacy

- Store only what the app needs: no real name, email only if you want, no location data, no tracking.
- Limit sign-ins, recovery codes and invitations: only a few attempts per address and per account.
- The server already rejects requests from other sites today, and that stays.
- Deleting an account removes all personal data at once, and from the backups after 30 days at the latest.
- Logs without card data, deleted after 14 days.
- Roles: person and operator. The operator can block and delete accounts, but cannot open private collections in the
  app. Technically, the operator can access the database. The privacy policy has to say so.

## Moving the existing data

1. The migration creates an account and gives it everything that is already there. At home you do not notice it.
2. One command brings the whole database to the server (`npm run server upload`), including the price history.

## Order

Each step can be released on its own.

1. **Server without accounts** (built, [guide](../server.md)): one person, access with the key in the link.
2. **Owners in the database:** `user_id`, counting per person, the test with two accounts.
3. **Sign-in:** passkey, sessions, recovery codes, invitations, list of devices. Also backups that run by themselves,
   because from here on the server also holds other people's cards.
4. **Profiles and sharing:** profile page, visibility per deck and collection, export, deleting the account.
5. **Friends and trades:** requests, trade list, “Who has what I am missing?”, shared collections.

Step 2 is the riskiest one, because it touches almost every query. It should therefore come alone, before anything
visible is built. Until step 3, nobody else may get the link, because everyone would see and change the same collection.

## Open question

**Should people sign in only with a passkey?** Proposal: yes, with an optional email address for emergencies.
