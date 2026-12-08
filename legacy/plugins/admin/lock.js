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
        "- /lock: Locks the current channel."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("lock")
        .setDescription("Lock the current channel.")
        .addStringOption(option =>
            option
                .setName("reason")
                .setDescription("The reason for locking this channel."))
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
                "Lock",
                ["You don't have permission to manage channel permissions."],
                "warn"
            );
            return;
        }

        if (!interaction.appPermissions.has(PermissionFlagsBits.ManageRoles)) {
            await replyContainer(
                interaction,
                "Lock",
                ["I don't have permission to manage channel permissions!"],
                "warn"
            );
            return;
        }

        // Check channel compatibility.
        if (!channel || !channel.permissionOverwrites || !channel.isTextBased()) {
            await replyContainer(
                interaction,
                "Lock",
                ["This channel cannot be locked."],
                "warn"
            );
            return;
        }

        // Check whether the channel is already locked.
        const overwrite = channel.permissionOverwrites.cache.get(everyone.id);

        if (overwrite && overwrite.deny.has(PermissionFlagsBits.SendMessages)) {
            await replyContainer(
                interaction,
                "Lock",
                ["Messaging is already denied for @everyone in this channel."],
                "info"
            );
            return;
        }

        await interaction.deferReply();

        // Lock the channel.
        try {
            await channel.permissionOverwrites.edit(
                everyone,
                {
                    SendMessages: false
                },
                {
                    reason: reason
                }
            );
        } catch (error) {
            await replyContainer(
                interaction,
                "Lock",
                [`Failed to lock this channel: ${error.message}`],
                "warn"
            );
            return;
        }

        await replyContainer(
            interaction,
            "Lock",
            [
                `Locked <#${channel.id}> for @everyone.`,
                `Reason: ${reason}`
            ],
            "info"
        );

        await moderateContainer(
            interaction.client,
            interaction.guildId,
            "info",
            `**Channel Locked**\n` +
            `Channel: <#${channel.id}>\n` +
            `Moderator: <@${interaction.user.id}>\n` +
            `Reason: ${reason}`
        );
    }
};