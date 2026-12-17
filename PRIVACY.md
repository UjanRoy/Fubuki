# Fubuki Privacy Policy

Last updated: December 16, 2026

This policy explains what data the Fubuki Discord bot ("Fubuki", "the bot") handles, why, and what choices you have. The bot is operated by UjanRoy ("the operator").

## 1. What the bot handles

**Saved until deleted (in the bot's database)**
- Your Discord user ID.
- When you accepted the Terms of Service, and when you first used the bot.
- A count of messages you have sent to the bot.
- Your relationship state with the bot: an affection score, a status label (for example "friend"), the bot's last mood, and when you last talked.
- Short memory notes the AI chooses to save about you from your conversations (each limited to 160 characters).
- Your account tier and any badges.
- If you use the optional bring-your-own-key feature, your own Gemini API key, stored in encrypted form.
- Whether you have been blocked from the bot by the operator, and the reason.

**Saved per server**
- The server ID, which channels have the bot enabled, and which persona each channel uses.
- **Server badges:** the Discord user IDs of people a server administrator has given a Moderator or Admin badge, and which badge each person has.
- **Server block list:** the Discord user IDs of people that server's staff have blocked from using the bot in that server, who blocked them, when, and an optional short reason (up to 200 characters).

**Kept temporarily (in a cache)**
- The most recent messages in a channel where the bot is active (up to 30), plus a short summary of the conversation. These expire about 3 hours after the last activity in that channel.
- Usage counters and a cached copy of your relationship state, which expire after about 24 hours.

The bot does not keep a permanent log of your chat messages. Only the memory notes, relationship data, and the per-server records above are saved long term.

## 2. How your messages are used
When you talk to the bot (by mentioning it, in a channel where it is enabled, or in a DM), the bot sends the recent conversation, your Discord display name, any memory notes about you, and any images you attached to the Google Gemini API so that the AI can write a reply. If you use the bring-your-own-key feature, requests are made with your key. Google's terms and privacy policy apply to data they receive; please read them.

## 3. Moderation actions
Server staff can ask the bot to mute (timeout), kick, ban, unban or delete messages, or to block someone from using the bot in that server. Whether a person is allowed to give such an order is decided by the bot from Discord permissions and the server badges described above, not by the AI.

- The bot carries out the action through Discord. Discord records it in that server's audit log, together with the staff member's username and ID and the reason given. That audit log belongs to the server and is controlled by Discord and the server's administrators. The bot does not keep its own separate log of these actions.
- When the bot deletes a message, it is removed from Discord. A copy of the text may remain in the bot's temporary conversation cache until that cache expires (about 3 hours).
- Block list entries stay saved until server staff remove them.

## 4. Safety reports
If the AI provider's safety filter blocks a message, the bot may post a report to a private moderation channel. The report includes your username and ID, the server and channel IDs, the message that triggered the filter, and the recent conversation in that channel. These reports are visible to the operator and appointed moderators and stay in that channel until they are deleted.

## 5. Services that process data
- **Discord**, where the bot runs and where your messages come from.
- **Google (Gemini API)**, which generates the AI replies.
- **Redis and Couchbase**, hosted database services used for the cache and the saved data above.

The operator does not sell your data or use it for advertising.

## 6. Your choices
- **Delete your data:** contact the operator (see below) and ask. Your saved data (relationship state, memory notes, and other records) will be deleted. Cached data expires on its own within about a day.
- **Server badges and blocks:** server administrators can see badge holders and blocked users with `/serverbadge list` and remove a badge with `/serverbadge remove`. Staff can lift a block by ordering the bot to unblock the person. A server administrator can also ask the operator to delete all of that server's saved records.
- **Stop using the bot:** you can stop talking to it at any time. Server admins can remove it from their server.
- **Bring-your-own-key:** your key is yours; you can revoke it in your Google account at any time.

## 7. Security
Saved API keys are encrypted. The bot's systems are protected with access credentials that only the operator has. No online service is perfectly secure, so the operator cannot guarantee absolute security.

## 8. Children
The bot is not intended for children under 13 (or the minimum age Discord sets in your country). If you believe a child has used it, contact the operator and the data will be removed.

## 9. Changes
This policy may be updated. The date at the top shows the latest version.

## 10. Contact
Questions or deletion requests: ujanroy(discord), ujanroy2020@gmail.com(email)