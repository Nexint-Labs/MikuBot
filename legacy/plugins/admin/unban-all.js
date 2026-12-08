const { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder, MessageFlags } = require("discord.js");
const { confirm } = require("../../functions/legacyConfirm.js");
const { replyContainer } = require("../../functions/portableReply.js");
const { moderateContainer } = require("../../functions/portableModeration.js");

module.exports = {
    cooldown: 60,
    data: new SlashCommandBuilder()
        .setName("unban-all")
        .setDescription("Unban all banned users in this server.")
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .setContexts(InteractionContextType.Guild)
        .addStringOption(option =>
            option.setName("reason").setDescription("Reason for the mass unban.").setMaxLength(400)),

    async execute(interaction) {
        if (!interaction.guild || interaction.guild.ownerId !== interaction.user.id) {
            return await interaction.reply({ content: "Only the server owner can execute this command.", flags: MessageFlags.Ephemeral });
        }
        if (!interaction.appPermissions?.has(PermissionFlagsBits.BanMembers)) {
            return await interaction.reply({ content: "I need Ban Members permission.", flags: MessageFlags.Ephemeral });
        }

        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const reason = interaction.options.getString("reason") ?? "Mass unban requested by the server owner.";
        const bannedUsers = [];
        let after;
        while (true) {
            const bans = await interaction.guild.bans.fetch({ limit: 1000, after, cache: false });
            if (!bans.size) {
                break;
            }
            for (const ban of bans.values()) {
                bannedUsers.push(ban.user.id);
            }
            if (bans.size < 1000) {
                break;
            }
            const next = bans.lastKey();
            if (next === after) {
                throw new Error("Ban pagination did not advance.");
            }
            after = next;
        }
        if (!bannedUsers.length) {
            return await replyContainer(interaction, "Unban All", ["No banned users."], "info");
        }
        if (!await confirm(interaction, "Unban " + bannedUsers.length + " users? This cannot be automatically reversed.")) {
            return await interaction.editReply({ content: "Mass unban cancelled.", components: [] });
        }

        await interaction.editReply({ content: "Unbanning users...", components: [] });
        let successful = 0;
        let failed = 0;
        for (const userId of bannedUsers) {
            try {
                await interaction.guild.bans.remove(userId, reason);
                successful++;
            } catch (error) {
                failed++;
                console.error(error);
            }
        }
        const lines = [
            "Total: " + bannedUsers.length,
            "Successfully unbanned: " + successful,
            "Failed: " + failed,
            "Reason: " + reason
        ];
        await interaction.editReply({ content: "" });
        await replyContainer(interaction, "Unban All", lines, "info");
        await moderateContainer(interaction.client, interaction.guildId, "info", lines.join("\n"), null, interaction.user);
    }
};
