const {
    InteractionContextType,
    PermissionFlagsBits,
    SlashCommandBuilder
} = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");
const { moderateContainer } = require("../../functions/portableModeration.js");

module.exports = {
    module: "mod",

    helpMenu: [
        "- /unlock: Unlocks the current channel."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("unlock")
        .setDescription("Unlock the current channel.")
        .addStringOption(option =>
            option
                .setName("reason")
                .setDescription("The reason for unlocking this channel."))
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {

        const channel = interaction.channel;
        const everyone = interaction.guild.roles.everyone;

        let reason = interaction.options.getString("reason");

        if (reason === null) {
            reason = "No reason given.";
        }

        // Check permissions.
        if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageRoles)) {
            await replyContainer(
                interaction,
                "Unlock",
                ["You don't have permission to manage channel permissions."],
                "warn"
            );
            return;
        }

        if (!interaction.appPermissions.has(PermissionFlagsBits.ManageRoles)) {
            await replyContainer(
                interaction,
                "Unlock",
                ["I don't have permission to manage channel permissions!"],
                "warn"
            );
            return;
        }

        // Check channel compatibility.
        if (!channel || !channel.permissionOverwrites || !channel.isTextBased()) {
            await replyContainer(
                interaction,
                "Unlock",
                ["This channel cannot be unlocked."],
                "warn"
            );
            return;
        }

        // Check whether the channel is locked.
        const overwrite = channel.permissionOverwrites.cache.get(everyone.id);

        if (!overwrite || !overwrite.deny.has(PermissionFlagsBits.SendMessages)) {
            await replyContainer(
                interaction,
                "Unlock",
                ["Messaging is not explicitly denied for @everyone in this channel."],
                "info"
            );
            return;
        }

        await interaction.deferReply();

        // Reset the messaging permission.
        try {
            await channel.permissionOverwrites.edit(
                everyone,
                {
                    SendMessages: null
                },
                {
                    reason: reason
                }
            );
        } catch (error) {
            await replyContainer(
                interaction,
                "Unlock",
                [`Failed to unlock this channel: ${error.message}`],
                "warn"
            );
            return;
        }

        await replyContainer(
            interaction,
            "Unlock",
            [
                `Unlocked <#${channel.id}> for @everyone.`,
                `Reason: ${reason}`
            ],
            "info"
        );

        await moderateContainer(
            interaction.client,
            interaction.guildId,
            "info",
            `**Channel Unlocked**\n` +
            `Channel: <#${channel.id}>\n` +
            `Moderator: <@${interaction.user.id}>\n` +
            `Reason: ${reason}`
        );
    }
};