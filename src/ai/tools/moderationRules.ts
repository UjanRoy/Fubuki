/**
 * Pure moderation rules: no Discord or database imports, so they are easy to test.
 * Every authorization decision the bot makes about moderation lives here or in moderate.ts,
 * never in the AI prompt.
 */

export const MOD_ACTIONS = [
    'mute',
    'unmute',
    'kick',
    'ban',
    'unban',
    'delete_messages',
    'blacklist',
    'unblacklist',
] as const;

export type ModAction = (typeof MOD_ACTIONS)[number];

const MOD_ACTION_SET: ReadonlySet<string> = new Set(MOD_ACTIONS);

export function isModAction(value: unknown): value is ModAction {
    return typeof value === 'string' && MOD_ACTION_SET.has(value);
}

/** Authority ranks. A higher rank may act on a strictly lower one, never on an equal or higher one. */
export const RANK = { none: 0, moderator: 1, admin: 2, owner: 3 } as const;
export type Rank = (typeof RANK)[keyof typeof RANK];

/** How server badges are shown in /profile and /serverbadge. */
export const STAFF_LABELS = { moderator: '🛡️ Moderator', admin: '⚔️ Admin' } as const;

/** Actions a moderator badge may run. Everything else needs the admin badge. */
const MODERATOR_ACTIONS: ReadonlySet<ModAction> = new Set<ModAction>([
    'mute',
    'unmute',
    'blacklist',
    'unblacklist',
]);

export function minRankFor(action: ModAction): Rank {
    return MODERATOR_ACTIONS.has(action) ? RANK.moderator : RANK.admin;
}

export function canRunAction(invokerRank: number, action: ModAction): boolean {
    return invokerRank >= minRankFor(action);
}

/** Strict outranking. Nobody can ever target the server owner, and equal ranks never act on each other. */
export function canTarget(invokerRank: number, targetRank: number): boolean {
    if (invokerRank <= RANK.none) return false;
    if (targetRank >= RANK.owner) return false;
    return invokerRank > targetRank;
}

export const DEFAULT_MUTE_MINUTES = 10;
/** Discord's timeout limit is 28 days. */
export const MAX_MUTE_MINUTES = 28 * 24 * 60;

export function clampMuteMinutes(raw: unknown): number {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULT_MUTE_MINUTES;
    return Math.min(MAX_MUTE_MINUTES, Math.max(1, Math.trunc(raw)));
}

export const MAX_DELETE_COUNT = 10;

export function clampDeleteCount(raw: unknown): number {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
    return Math.min(MAX_DELETE_COUNT, Math.max(1, Math.trunc(raw)));
}

export function formatMinutes(minutes: number): string {
    const plural = (n: number, unit: string): string => `${n} ${unit}${n === 1 ? '' : 's'}`;
    if (minutes % 1440 === 0) return plural(minutes / 1440, 'day');
    if (minutes % 60 === 0) return plural(minutes / 60, 'hour');
    return plural(minutes, 'minute');
}

export const MAX_TARGETS = 5;

/** Pulls user IDs out of "<@123>" mentions or bare IDs. Callers must still validate them. */
export function extractMentionIds(text: unknown): string[] {
    if (typeof text !== 'string') return [];
    const ids = new Set<string>();
    for (const match of text.matchAll(/<@!?(\d{15,25})>|\b(\d{17,20})\b/g)) {
        const id = match[1] ?? match[2];
        if (id) ids.add(id);
    }
    return [...ids].slice(0, MAX_TARGETS);
}

/** Text that appears in the server's Discord audit log next to the action. */
export function auditReason(invokerName: string, invokerId: string, reason: unknown): string {
    const why = typeof reason === 'string' && reason.trim() ? reason.trim() : 'no reason given';
    return `Fubuki: ordered by ${invokerName} (${invokerId}) - ${why}`.replace(/[\r\n]+/g, ' ').slice(0, 450);
}

/** Sliding-window limiter so a mistake or abuse can't turn into a mass-action. */
export class ActionLimiter {
    private readonly hits = new Map<string, number[]>();

    constructor(
        private readonly max: number,
        private readonly windowMs: number,
    ) {}

    tryTake(key: string, now: number = Date.now()): boolean {
        const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
        if (recent.length >= this.max) {
            this.hits.set(key, recent);
            return false;
        }
        recent.push(now);
        this.hits.set(key, recent);
        return true;
    }
}
