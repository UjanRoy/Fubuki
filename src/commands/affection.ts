import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { Users } from '../db/database.js';
import { getUserState, saveUserState } from '../db/redisStore.js';
import { isOwner } from '../config/config.js';
import { RELATIONSHIP_CONFIG } from '../config/relationshipConfig.js';
import type { RelationshipStatus } from '../config/relationshipConfig.js';
import { clamp, deriveStatus, normalizeRelationship, roundAffection } from '../utils/relationship.js';
import type { RelationshipState } from '../utils/relationship.js';
import { baseEmbed, EMBED_COLORS as COLORS } from '../utils/embeds.js';
import type { Command } from '../types/index.js';

const STATUS_CHOICES: { name: string; value: RelationshipStatus }[] = [
    { name: 'Enemy', value: 'enemy' },
    { name: 'Stranger', value: 'stranger' },
    { name: 'Friend', value: 'friend' },
    { name: 'Close friend', value: 'close_friend' },
    { name: 'Bestie', value: 'bestie' },
    { name: 'Lovers', value: 'lovers' },
];

/** Lowest affection score that still maps to the given status (see deriveStatus). */
function affectionForStatus(status: RelationshipStatus): number {
    const t = RELATIONSHIP_CONFIG.statusThresholds;
    switch (status) {
        case 'enemy':
            return t.enemy;
        case 'stranger':
            return Math.min(0, t.friend - 1);
        case 'friend':
            return t.friend;
        case 'close_friend':
            return t.closeFriend;
        case 'bestie':
            return t.bestie;
        case 'lovers':
            return t.lovers;
    }
}

const md = (text: string): string => '```md\n' + text + '\n```';

export default {
    data: new SlashCommandBuilder()
        .setName('affection')
        .setDescription('Dev only: set a user\'s affection score and/or relationship status')
        .addNumberOption((opt) =>
            opt
                .setName('affection')
                .setDescription('New score from -100 to 100 (the status follows the score)')
                .setMinValue(-100)
                .setMaxValue(100)
                .setRequired(false),
        )
        .addStringOption((opt) =>
            opt
                .setName('status')
                .setDescription('Jump to a status (sets the score to that status\' lowest value)')
                .addChoices(...STATUS_CHOICES)
                .setRequired(false),
        )
        .addUserOption((opt) =>
            opt.setName('user').setDescription('Target user (default: you)').setRequired(false),
        ),

    // Dev guild only, like /operation.
    global: false,
    cooldown: 3,

    execute: async (interaction: ChatInputCommandInteraction): Promise<void> => {
        if (!isOwner(interaction.user.id)) {
            await interaction.reply({
                embeds: [baseEmbed(interaction, '🚫 Developer Only', md('# Access Denied\n> This command is reserved for bot developers.'), COLORS.error)],
                flags: 64,
            });
            return;
        }

        const target = interaction.options.getUser('user') ?? interaction.user;
        const affectionOpt = interaction.options.getNumber('affection');
        const statusOpt = interaction.options.getString('status') as RelationshipStatus | null;

        if (affectionOpt === null && statusOpt === null) {
            await interaction.reply({
                embeds: [baseEmbed(interaction, '❓ Nothing to change', md('# Give an affection score, a status, or both.'), COLORS.warning)],
                flags: 64,
            });
            return;
        }

        await interaction.deferReply({ flags: 64 });

        try {
            const user = await Users.get(target.id);
            if (!user) {
                await interaction.editReply({
                    embeds: [baseEmbed(interaction, '❌ Unknown user', md(`# ${target.username} has not used the bot yet\n> They need to accept the ToS first.`), COLORS.error)],
                });
                return;
            }

            // Same source of truth the chat pipeline reads: Redis first, then the database.
            const state = await getUserState(target.id);
            const current = normalizeRelationship(state.rel ?? user.relationship);

            const requested =
                affectionOpt ?? (statusOpt ? affectionForStatus(statusOpt) : current.affection);
            const affection = roundAffection(
                clamp(RELATIONSHIP_CONFIG.scoring.floor, RELATIONSHIP_CONFIG.scoring.ceiling, requested),
            );

            // Status is always derived from the score, exactly like a normal turn does,
            // otherwise the next message would snap it back.
            const status = deriveStatus(affection);
            const next: RelationshipState = {
                ...current,
                affection,
                status,
                sinceAt: status !== current.status ? Date.now() : current.sinceAt,
            };

            // Write both places: Redis is the hot copy (24h), the database is permanent.
            await Promise.all([
                Users.update(target.id, { relationship: next }, user),
                saveUserState(target.id, { ...state, rel: next }),
            ]);

            const note =
                affectionOpt !== null && statusOpt !== null && statusOpt !== status
                    ? `\n> Note: a score of ${affection} means "${status}", so the status follows the score.`
                    : '';

            await interaction.editReply({
                embeds: [
                    baseEmbed(
                        interaction,
                        '💞 Relationship updated',
                        md(
                            `# ${target.username}\n` +
                                `> Affection: ${roundAffection(current.affection)} -> ${affection}\n` +
                                `> Status: ${current.status} -> ${status}` +
                                note,
                        ),
                        COLORS.success,
                    ),
                ],
            });
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            await interaction.editReply({
                embeds: [baseEmbed(interaction, '❌ Error', md(`# Could not update\n> ${message}`), COLORS.error)],
            });
        }
    },
} as Command;