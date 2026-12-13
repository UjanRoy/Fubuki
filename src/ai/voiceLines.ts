// Out-of-model fallback copy.
// Error + quota replies are embeds (see utils/embeds.ts) — this module is only
// for short text nudges where an embed would be noisy (per-message cooldown).

const COOLDOWN_LINES = [
    'one sec — still finishing your last message',
    'give me a moment, almost done',
    'just a second, one thing at a time',
];

const BLOCKED_LINES = [
    "no. I'm not touching that one.",
    'Pass. Ask me something else.',
    "Not going there. Next topic.",
    "That's a no from me.",
    'Hard pass. Try again with something worth my time.',
    "I don't do that one. What else?",
    'Not happening. Move on.',
];

function pick(lines: readonly string[]): string {
    return lines[Math.floor(Math.random() * lines.length)]!;
}

export function cooldownLine(): string {
    return pick(COOLDOWN_LINES);
}

/** Safety-block nudge — plain in-character text, no embed. */
export function blockedLine(): string {
    return pick(BLOCKED_LINES);
}
