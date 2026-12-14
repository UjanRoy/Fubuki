import { PermissionFlagsBits } from 'discord.js';
import type { Guild, GuildMember, Message } from 'discord.js';
import { Guilds } from '../../db/database.js';
import type { ToolContext } from '../../types/ai.js';
import {
    ActionLimiter,
    RANK,
    auditReason,
    canRunAction,
    canTarget,
    clampDeleteCount,
    clampMuteMinutes,
    extractMentionIds,
    formatMinutes,
    isModAction,
} from './moderationRules.js';
import type { ModAction, Rank } from './moderationRules.js';

export const MODERATE_TOOL = 'moderate_member';

/** At most 10 moderation orders per minute per staff member per server. */
const limiter = new ActionLimiter(10, 60_000);

/** Discord permission the bot itself needs per action. Blacklisting is bot-side only. */
const BOT_PERMISSION: Record<ModAction, { flag: bigint; name: string } | null> = {
    mute: { flag: PermissionFlagsBits.ModerateMembers, name: 'Timeout Members' },
    unmute: { flag: PermissionFlagsBits.ModerateMembers, name: 'Timeout Members' },
    kick: { flag: PermissionFlagsBits.KickMembers, name: 'Kick Members' },
    ban: { flag: PermissionFlagsBits.BanMembers, name: 'Ban Members' },
    unban: { flag: PermissionFlagsBits.BanMembers, name: 'Ban Members' },
    delete_messages: null, // checked per channel instead
    blacklist: null,
    unblacklist: null,
};

interface Outcome {
    ok: boolean;
    text: string;
}

const ok = (text: string): Outcome => ({ ok: true, text });
const fail = (text: string): Outcome => ({ ok: false, text });

type Resolved = { ok: true; member: GuildMember | null; name: string } | { ok: false; text: string };

/**
 * Authority comes from Discord and from the badges this server's admins handed out.
 * Nothing the AI says can change it.
 */
async function rankOf(guild: Guild, userId: string, member: GuildMember | null): Promise<Rank> {
    if (guild.ownerId === userId) return RANK.owner;
    if (member?.permissions.has(PermissionFlagsBits.Administrator)) return RANK.admin;
    const level = await Guilds.getStaffLevel(guild.id, userId);
    if (level === 'admin') return RANK.admin;
    if (level === 'moderator') return RANK.moderator;
    return RANK.none;
}

/** Only people the staff member actually @mentioned (or replied to) can be targeted. */
async function allowedTargets(message: Message<true>): Promise<Set<string>> {
    const ids = new Set<string>();
    for (const user of message.mentions.users.values()) ids.add(user.id);
    if (message.reference?.messageId) {
        const ref = await message.fetchReference().catch(() => null);
        if (ref) ids.add(ref.author.id);
    }
    return ids;
}

async function resolveTarget(
    ctx: ToolContext,
    guild: Guild,
    invokerRank: Rank,
    id: string,
    allowed: Set<string>,
): Promise<Resolved> {
    const client = ctx.message.client;
    if (id === client.user?.id) return { ok: false, text: "Fubuki won't do that to herself." };
    if (id === ctx.requesterId) return { ok: false, text: "they can't target themselves." };
    if (!allowed.has(id)) {
        return { ok: false, text: "that user wasn't @mentioned in the order or replied to, so nothing was done to them." };
    }

    const member = await guild.members.fetch(id).catch(() => null);
    const name = member?.user.username ?? (await client.users.fetch(id).then((u) => u.username).catch(() => id));
    const targetRank = await rankOf(guild, id, member);
    if (!canTarget(invokerRank, targetRank)) {
        return { ok: false, text: `${name} has the same or higher authority in this server, so Fubuki can't act on them.` };
    }
    return { ok: true, member, name };
}

async function applyAction(
    guild: Guild,
    action: ModAction,
    target: { member: GuildMember | null; name: string; id: string },
    invokerId: string,
    reason: string,
    args: Record<string, unknown>,
): Promise<Outcome> {
    const { member, name, id } = target;
    try {
        switch (action) {
            case 'mute': {
                if (!member) return fail(`${name} isn't in this server.`);
                if (!member.moderatable) return fail(`${name}'s role is above Fubuki's, or they're protected.`);
                const minutes = clampMuteMinutes(args.duration_minutes);
                await member.timeout(minutes * 60_000, reason);
                return ok(`muted ${name} for ${formatMinutes(minutes)}`);
            }
            case 'unmute': {
                if (!member) return fail(`${name} isn't in this server.`);
                if (!member.moderatable) return fail(`${name}'s role is above Fubuki's, or they're protected.`);
                await member.timeout(null, reason);
                return ok(`unmuted ${name}`);
            }
            case 'kick': {
                if (!member) return fail(`${name} isn't in this server.`);
                if (!member.kickable) return fail(`${name}'s role is above Fubuki's, or they're protected.`);
                await member.kick(reason);
                return ok(`kicked ${name}`);
            }
            case 'ban': {
                if (member && !member.bannable) return fail(`${name}'s role is above Fubuki's, or they're protected.`);
                await guild.members.ban(id, { reason });
                return ok(`banned ${name}`);
            }
            case 'unban': {
                await guild.bans.remove(id, reason);
                return ok(`unbanned ${name}`);
            }
            case 'blacklist': {
                const why = typeof args.reason === 'string' && args.reason.trim() ? args.reason.trim().slice(0, 200) : null;
                await Guilds.setBlocked(guild.id, id, { by: invokerId, at: Date.now(), reason: why });
                return ok(`${name} is now blocked from using Fubuki in this server`);
            }
            case 'unblacklist': {
                await Guilds.setBlocked(guild.id, id, null);
                return ok(`${name} can use Fubuki again in this server`);
            }
            default:
                return fail('unsupported action.');
        }
    } catch (err) {
        const detail = err instanceof Error ? err.message : 'unknown error';
        return fail(`Discord refused the action on ${name}: ${detail}`);
    }
}

function summarize(outcomes: Outcome[]): string {
    const done = outcomes.filter((o) => o.ok).map((o) => `- ${o.text}`);
    const failed = outcomes.filter((o) => !o.ok).map((o) => `- could not: ${o.text}`);
    const head = failed.length === 0 ? 'DONE:' : done.length === 0 ? 'FAILED:' : 'PARTIAL:';
    return [head, ...done, ...failed].join('\n');
}

async function deleteFlow(
    ctx: ToolContext,
    message: Message<true>,
    guild: Guild,
    me: GuildMember | null,
    invokerRank: Rank,
    ids: string[],
    allowed: Set<string>,
    args: Record<string, unknown>,
): Promise<string> {
    const channel = message.channel;
    if (!me || !channel.permissionsFor(me)?.has(PermissionFlagsBits.ManageMessages)) {
        return 'FAILED: Fubuki is missing the "Manage Messages" permission in this channel. An admin needs to grant it.';
    }

    // Reply path: delete exactly the message they replied to.
    if (ids.length === 0) {
        if (!message.reference?.messageId) {
            return 'FAILED: no target. They need to reply to the message to delete, or @mention whose messages to clear.';
        }
        const ref = await message.fetchReference().catch(() => null);
        if (!ref) return 'FAILED: could not find the message they replied to.';
        if (ref.author.id !== ctx.requesterId) {
            const authorMember = await guild.members.fetch(ref.author.id).catch(() => null);
            const authorRank = await rankOf(guild, ref.author.id, authorMember);
            if (!canTarget(invokerRank, authorRank)) {
                return `DENIED: ${ref.author.username} has the same or higher authority in this server. Nothing was deleted. Decline briefly.`;
            }
        }
        if (!ref.deletable) return 'FAILED: that message cannot be deleted.';
        const deleted = await ref.delete().then(() => true, () => false);
        return deleted ? 'DONE:\n- deleted that message' : 'FAILED:\n- could not: Discord refused to delete it.';
    }

    // Mention path: the last few messages from each @mentioned person in this channel.
    const count = clampDeleteCount(args.count);
    const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
    if (!recent) return "FAILED: couldn't read recent messages in this channel.";

    const outcomes: Outcome[] = [];
    for (const id of ids) {
        const resolved = await resolveTarget(ctx, guild, invokerRank, id, allowed);
        if (!resolved.ok) {
            outcomes.push(fail(resolved.text));
            continue;
        }
        const theirs = [...recent.values()]
            .filter((m) => m.author.id === id && m.deletable && m.id !== message.id)
            .slice(0, count);
        if (theirs.length === 0) {
            outcomes.push(fail(`no recent messages from ${resolved.name} to delete here.`));
            continue;
        }
        let deleted = 0;
        for (const m of theirs) {
            if (await m.delete().then(() => true, () => false)) deleted += 1;
        }
        outcomes.push(
            deleted > 0
                ? ok(`deleted ${deleted} message${deleted === 1 ? '' : 's'} from ${resolved.name}`)
                : fail(`Discord refused to delete ${resolved.name}'s messages.`),
        );
    }
    return summarize(outcomes);
}

export async function executeModerate(ctx: ToolContext, args: Record<string, unknown>): Promise<string> {
    const action = args.mod_action;
    if (!isModAction(action)) return 'FAILED: no valid moderation action given. Ask what they want done.';

    const message = ctx.message;
    if (!message.inGuild()) return 'FAILED: moderation only works inside a server.';

    const guild = message.guild;
    const invokerName = message.author.username;
    const invoker = message.member ?? (await guild.members.fetch(ctx.requesterId).catch(() => null));
    const invokerRank = await rankOf(guild, ctx.requesterId, invoker);

    // Authorization. Decided here, from Discord data and the stored badges, never from the AI.
    if (invokerRank === RANK.none) {
        return `DENIED: ${invokerName} is not staff in this server. Nothing was done. Refuse in one short in-character line; don't explain how staff works and don't retry.`;
    }
    if (!canRunAction(invokerRank, action)) {
        return `DENIED: ${invokerName} has the moderator badge, and "${action}" needs the admin badge. Nothing was done. Decline in one short in-character line.`;
    }
    if (!limiter.tryTake(`${guild.id}:${ctx.requesterId}`)) {
        return 'DENIED: too many moderation orders in the last minute. Nothing was done. Ask them to slow down.';
    }

    const me = guild.members.me ?? (await guild.members.fetchMe().catch(() => null));
    const needed = BOT_PERMISSION[action];
    if (needed && !me?.permissions.has(needed.flag)) {
        return `FAILED: Fubuki is missing the "${needed.name}" permission in this server. An admin needs to grant it to her role.`;
    }

    const allowed = await allowedTargets(message);
    let ids = extractMentionIds(args.target);

    if (action === 'delete_messages') {
        return deleteFlow(ctx, message, guild, me, invokerRank, ids, allowed, args);
    }

    // No explicit target: only fall back when exactly one person could be meant.
    if (ids.length === 0) {
        const botId = message.client.user?.id;
        const candidates = [...allowed].filter((id) => id !== botId && id !== ctx.requesterId);
        const only = candidates.length === 1 ? candidates[0] : undefined;
        if (only) ids = [only];
    }
    if (ids.length === 0) {
        return 'FAILED: no clear target. Ask them to @mention exactly who, or reply to that person\'s message.';
    }

    const reason = auditReason(invokerName, ctx.requesterId, args.reason);
    const outcomes: Outcome[] = [];
    for (const id of ids) {
        const resolved = await resolveTarget(ctx, guild, invokerRank, id, allowed);
        if (!resolved.ok) {
            outcomes.push(fail(resolved.text));
            continue;
        }
        outcomes.push(await applyAction(guild, action, { member: resolved.member, name: resolved.name, id }, ctx.requesterId, reason, args));
    }
    return summarize(outcomes);
}
