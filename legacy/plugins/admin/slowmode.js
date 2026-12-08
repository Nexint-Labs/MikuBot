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
        "- /slowmode: Configures channel slowmode."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("slowmode")
        .setDescription("Configure slowmode in this channel.")
        .addIntegerOption(option =>
            option
                .setName("seconds")
                .setDescription("Slowmode duration in seconds. 0 to disable.")
                .setMinValue(0)
                .setMaxValue(21600)
                .setRequired(true))
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {

        const channel = interaction.channel;
        const seconds = interaction.options.getInteger("seconds", true);

        // Check permissions.
        if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels)) {
            await replyContainer(
                interaction,
                "Slowmode",
                ["You don't have permission to manage channels."],
                "warn"
            );
            return;
        }

        if (!interaction.appPermissions.has(PermissionFlagsBits.ManageChannels)) {
            await replyContainer(
                interaction,
                "Slowmode",
                ["I don't have permission to manage channels!"],
                "warn"
            );
            return;
        }

        // Check channel compatibility.
        if (!channel || typeof channel.setRateLimitPerUser !== "function") {
            await replyContainer(
                interaction,
                "Slowmode",
                ["This channel does not support slowmode."],
                "warn"
            );
            return;
        }

        await interaction.deferReply();

        // Update slowmode.
        try {
            await channel.setRateLimitPerUser(
                seconds,
                `Slowmode configured by ${interaction.user.username}`
            );
        } catch (error) {
            await replyContainer(
                interaction,
                "Slowmode",
                [`Failed to configure slowmode: ${error.message}`],
                "warn"
            );
            return;
        }

        let description;

        if (seconds === 0) {
            description = `Disabled slowmode in <#${channel.id}>.`;
        } else {
            description = `Set slowmode to ${seconds} second(s) in <#${channel.id}>.`;
        }

        await replyContainer(
            interaction,
            "Slowmode",
            [description],
            "info"
        );

        await moderateContainer(
            interaction.client,
            interaction.guildId,
            "info",
            `${description}\nModerator: <@${interaction.user.id}>`
        );
    }
};