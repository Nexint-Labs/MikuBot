const { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, ChannelType } = require("discord.js");
const { configureRevive } = require("../../functions/chatRevive.js");
const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName("chat-revive-config")
        .setDescription("Configure chat revival.")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .setContexts(InteractionContextType.Guild)
        .addBooleanOption(option =>
            option.setName("enabled").setDescription("Enable chat revival.").setRequired(true))
        .addChannelOption(option =>
            option.setName("channel").setDescription("Revival channel.").addChannelTypes(ChannelType.GuildText))
        .addRoleOption(option =>
            option.setName("role").setDescription("Role to ping."))
        .addIntegerOption(option =>
            option.setName("cooldown").setDescription("Cooldown in seconds.").setMinValue(60).setMaxValue(604800)),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
            return await interaction.reply({ content: "Permission denied.", ephemeral: true });
        }
        await interaction.deferReply();
        if (!interaction.options.getBoolean("enabled")) {
            await configureRevive(interaction.guildId, null);
            return await replyContainer(interaction, "Chat Revival", ["Disabled."], "info");
        }
        const channel = interaction.options.getChannel("channel");
        const role = interaction.options.getRole("role");
        if (!channel || !role || role.id === interaction.guildId) {
            return await replyContainer(interaction, "Chat Revival", ["Select a channel and a role other than @everyone."], "warn");
        }
        const cooldown = interaction.options.getInteger("cooldown") ?? 3600;
        await configureRevive(interaction.guildId, channel.id, role.id, cooldown);
        await replyContainer(interaction, "Chat Revival", ["Configuration saved."], "info");
    }
};
