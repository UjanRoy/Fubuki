import {
    ChatInputCommandInteraction,
    InteractionContextType,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from 'discord.js';
import { Guilds } from '../db/database.js';
import type { StaffLevel } from '../db/database.js';
import { STAFF_LABELS } from '../ai/tools/moderationRules.js';
import { baseEmbed, EMBED_COLORS as COLORS } from '../utils/embeds.js';
import type { Command } from '../types/index.js';

const md = (text: string): string => '```md\n' + text + '\n```';

const MAX_LIST_LINES = 25;

export default {
    data: new SlashCommandBuilder()
        .setName('serverbadge')
        .setDescription('Server admins only: give or remove the Moderator / Admin badge for this server')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .setContexts(InteractionContextType.Guild)
        .addSubcommand((sub) =>
            sub
                .setName('give')
                .setDescription('Give someone a server badge')
                .addUserOption((opt) => opt.setName('user').setDescription('Who gets the badge').setRequired(true))
                .addStringOption((opt) =>
                    opt
                        .setName('badge')
                        .setDescription('Moderator: mute and blacklist. Admin: also kick, ban and delete messages')
                        .addChoices(
                            { name: 'Moderator', value: 'moderator' },
                            { name: 'Admin', value: 'admin' },
                        )
                        .setRequired(true),
                ),
        )
        .addSubcommand((sub) =>
            sub
                .setName('remove')
                .setDescription('Remove someone\'s server badge')
                .addUserOption((opt) => opt.setName('user').setDescription('Whose badge to remove').setRequired(true)),
        )
        .addSubcommand((sub) => sub.setName('list').setDescription('Show this server\'s badge holders and blocked users')),

    global: true,
    cooldown: 3,

    execute: async (interaction: ChatInputCommandInteraction): Promise<void> => {
        const guild = interaction.guild;

        // Checked in code too: server admins can change a command's default permissions in Discord.
        if (!guild || !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            await interaction.reply({
                embeds: [
                    baseEmbed(
                        interaction,
                        '🚫 Admins Only',
                        md('# Access Denied\n> Only server administrators can manage server badges.'),
                        COLORS.error,
                    ),
                ],
                flags: 64,
            });
            return;
        }

        await interaction.deferReply({ flags: 64 });
        const sub = interaction.options.getSubcommand();

        try {
            if (sub === 'list') {
                const [staff, blocked] = await Promise.all([Guilds.listStaff(guild.id), Guilds.listBlocked(guild.id)]);
                const staffLines = staff
                    .slice(0, MAX_LIST_LINES)
                    .map((s) => `${STAFF_LABELS[s.level]}: <@${s.userId}>`);
                const blockedLines = blocked.slice(0, MAX_LIST_LINES).map((b) => `🚫 <@${b.userId}>`);
                const description = [
                    '**Server badges**',
                    staffLines.length ? staffLines.join('\n') : '> No badge holders yet',
                    '',
                    '**Blocked from the bot**',
                    blockedLines.length ? blockedLines.join('\n') : '> Nobody',
                    '',
                    'Server owners and Discord Administrators always have full authority and need no badge.',
                ].join('\n');
                await interaction.editReply({
                    embeds: [baseEmbed(interaction, '🏷️ Server Badges', description, COLORS.primary)],
                    allowedMentions: { parse: [] },
                });
                return;
            }

            const target = interaction.options.getUser('user', true);

            if (target.bot) {
                await interaction.editReply({
                    embeds: [baseEmbed(interaction, '❌ Not allowed', md('# Bots can\'t hold server badges'), COLORS.error)],
                });
                return;
            }

            if (sub === 'give') {
                const level = interaction.options.getString('badge', true) as StaffLevel;

                const member = await guild.members.fetch(target.id).catch(() => null);
                const alreadyFull =
                    guild.ownerId === target.id || member?.permissions.has(PermissionFlagsBits.Administrator);
                if (alreadyFull) {
                    await interaction.editReply({
                        embeds: [
                            baseEmbed(
                                interaction,
                                'ℹ️ No badge needed',
                                md(`# ${target.username}\n> Owners and Discord Administrators already have full authority.`),
                                COLORS.warning,
                            ),
                        ],
                    });
                    return;
                }

                await Guilds.setStaff(guild.id, target.id, level);
                await interaction.editReply({
                    embeds: [
                        baseEmbed(
                            interaction,
                            '✅ Badge given',
                            md(`# ${target.username}\n> Server badge: ${level === 'admin' ? 'Admin' : 'Moderator'}`),
                            COLORS.success,
                        ),
                    ],
                });
                return;
            }

            // remove
            const had = await Guilds.getStaffLevel(guild.id, target.id);
            await Guilds.setStaff(guild.id, target.id, null);
            await interaction.editReply({
                embeds: [
                    baseEmbed(
                        interaction,
                        had ? '✅ Badge removed' : 'ℹ️ Nothing to remove',
                        md(`# ${target.username}\n> ${had ? 'Their server badge was removed.' : 'They had no server badge.'}`),
                        had ? COLORS.success : COLORS.warning,
                    ),
                ],
            });
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            await interaction.editReply({
                embeds: [baseEmbed(interaction, '❌ Error', md(`# Could not update badges\n> ${message}`), COLORS.error)],
            });
        }
    },
} as Command;
