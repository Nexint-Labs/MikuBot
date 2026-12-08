const { SlashCommandBuilder, InteractionContextType } = require("discord.js");
const { claimRevive } = require("../../functions/chatRevive.js");
const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName("chat-revive")
        .setDescription("Revive the chat in this server.")
        .setContexts(InteractionContextType.Guild)
        .addStringOption(option =>
            option.setName("msg").setDescription("Optional message.").setMaxLength(500)),

    async execute(interaction) {
        await interaction.deferReply();
        const result = await claimRevive(interaction.guildId, interaction.channelId);
        if (result.error) {
            return await replyContainer(interaction, "Revive Chat", [result.desc], "warn");
        }
        const lines = ["<@" + interaction.user.id + "> revived the chat!"];
        const message = interaction.options.getString("msg");
        if (message) {
            lines.push(message);
        }
        lines.push("Next ping available <t:" + result.nextAvailable + ":R>.");
        await replyContainer(interaction, "Revive Chat", lines, "info");
        const role = await interaction.guild.roles.fetch(result.roleId).catch(() => null);
        if (role && role.id !== interaction.guildId) {
            await interaction.channel.send({
                content: "<@&" + role.id + ">",
                allowedMentions: { parse: [], roles: [role.id] }
            });
        }
    }
};
