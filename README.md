# Fubuki

An AI chat bot for Discord that plays Fubuki, the "Blizzard of Hell" from *One Punch Man*. She remembers people, builds a relationship with each user over time, reacts with custom emoji, and can use a few tools (web search, DMs, reactions). Replies are generated with Google Gemini.

> **Unofficial fan project.** Not affiliated with or endorsed by the creators or publishers of *One Punch Man*.

This is a fork of [Alice](https://github.com/AliceAI-bot/Alice) by MaliciousByte, heavily modified: renamed, new persona and emoji, owner mode, no premium or vote gates, and an owner-only `/affection` command.

> **License:** source-available under [PolyForm Noncommercial 1.0.0](LICENSE.md), not OSI-approved open source. Noncommercial use only. Please read [LICENSE.md](LICENSE.md) before using or sharing this code.

## Features
- Persona-driven chat, set per channel with `/chat`
- Per-user relationship system (affection score and status) that changes her tone
- Short memory notes about each user and rolling conversation summaries- Server moderation by chat: staff with a Moderator or Admin badge can order Fubuki to mute, kick, ban, delete messages or block users
- Custom animated emoji tags, configured in `config.json`
- Web search, DM, ignore and reaction tools the AI can decide to use
- Optional bring-your-own Gemini key (`/byok`)
- Owner mode: she behaves differently with the person listed under `owner`

## Commands
| Command | What it does |
|---|---|
| `/chat` | Set up chat in a channel (needs Manage Channels) |
| `/profile` | Show your stats, relationship and badges |
| `/byok` | Use your own Gemini API key |
| `/reset_session` | Clear the recent conversation in a channel |
| `/serverbadge` | Server admins only: give or remove the Moderator / Admin badge for a server |
| `/help`, `/invite`, `/ping` | Help, invite link, latency |
| `/operation` | Owner and moderator tools (dev server only) |
| `/affection` | Owner only: set a user's affection and status (dev server only) |

## Requirements
- A current LTS version of [Node.js](https://nodejs.org)
- A Discord application with a bot token, and the **Message Content Intent** enabled
- A [Google Gemini API key](https://aistudio.google.com/apikey)
- A Redis database (for example a free Redis Cloud one)
- A Couchbase cluster (for example a free Couchbase Capella one)

## Setup
1. Clone the repo and install dependencies:
   ```
   npm install
   ```
   Newer npm versions block install scripts by default. If `couchbase` or `@swc/core` are reported as blocked, run `npm install-scripts approve couchbase @swc/core` and then `npm rebuild`.

2. Create a Couchbase bucket named `fubuki`, with two collections in the `_default` scope: `users` and `guilds` (set both to never expire). Create a database access user with read/write access to the bucket.

3. Create a `.env` file in the project root. It is ignored by Git, so never commit it:
   ```
   token=YOUR_DISCORD_BOT_TOKEN
   google_key_0=YOUR_GEMINI_API_KEY
   encryption_key=A_LONG_RANDOM_STRING
   redis_host=...
   redis_port=...
   redis_pass=...
   couchbase=couchbases://...
   couchbase_user=...
   couchbase_pass=...
   ```
   You can add `google_key_1`, `google_key_2` and so on for key rotation.

4. Edit `config.json`:
   - `devs`: your Discord user ID (owner permissions on the bot's admin commands)
   - `moderators`: IDs allowed to use moderation tools
   - `owner`: IDs she treats as her owner (see the `# Owner` section in the persona)
   - `devGuild`: the server where dev-only commands are registered
   - `logs`: channel IDs for moderation and flag reports
   - `emojis` and `badges`: your own emoji markup, for example `<a:name:ID>` for an animated emoji

5. Build and run:
   ```
   npm run build
   npm start
   ```
   Rebuild after every code change. `npm run check` type-checks without building.

Invite the bot with the `bot` and `applications.commands` scopes. It does not need Administrator. Moderation needs the Kick Members, Ban Members, Timeout Members and Manage Messages permissions.

## Customising
- **Personality:** `src/ai/instructions/Persona/default.txt`
- **General rules and tool instructions:** `src/ai/instructions/preset.txt` and `tools.txt`
- **Output rules:** `src/ai/context.ts`
- **Relationship tuning and message limits:** `src/config/relationshipConfig.ts`
- **AI model:** the `MODEL` constant in `src/integrations/google.ts`
- **New commands:** add a file in `src/commands/`, following `ping.ts`

## Legal
- [Terms of Service](TERMS.md)
- [Privacy Policy](PRIVACY.md)
- [License](LICENSE.md)