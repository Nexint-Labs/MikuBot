const {
    SlashCommandBuilder,
    InteractionContextType,
    PermissionFlagsBits,
    MessageFlags
} = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");
const { moderateContainer } = require("../../functions/portableModeration.js");
const { log } = require("@nexint/lumina/core/log.mjs");

module.exports = {
    module: "mod",

    helpMenu: [
        "- /purge: Bulk deletes messages in a channel."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("purge")
        .setDescription("Bulk delete messages in this channel.")
        .addIntegerOption(option =>
            option
                .setName("amount")
                .setDescription("Number of recent messages to check.")
                .setRequired(true)
                .setMinValue(1)
                .setMaxValue(100))
        .addUserOption(option =>
            option
                .setName("user")
                .setDescription("Only delete messages from this user."))
        .setDefaultMemberPermissions(
            PermissionFlagsBits.ManageMessages
        )
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {

        await interaction.deferReply({
            flags: MessageFlags.Ephemeral
        });

        const reply = async function (description, color = "info") {
            await replyContainer(
                interaction,
                "Purge",
                [description],
                color,
                null,
                {
                    ephemeral: true,
                    advert: false,
                    checkNotif: false
                }
            );
        };

        if (!interaction.inCachedGuild()) {
            await reply("This command only works in servers.", "warn");
            return;
        }

        if (!interaction.memberPermissions.has(
            PermissionFlagsBits.ManageMessages
        )) {
            await reply("You cannot manage messages!", "warn");
            return;
        }

        if (!interaction.appPermissions.has([
            PermissionFlagsBits.ManageMessages,
            PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.ViewChannel
        ])) {
            await reply("I don't have the required permissions!", "warn");
            return;
        }

        const channel = interaction.channel;

        if (!channel || typeof channel.bulkDelete !== "function") {
            await reply("Messages cannot be purged in this channel.", "warn");
            return;
        }

        const amount = interaction.options.getInteger("amount", true);
        const user = interaction.options.getUser("user");

        let deleted;

        try {
            const messages = await channel.messages.fetch({
                limit: amount
            });

            const selected = [];

            for (const message of messages.values()) {

                if (user && message.author.id !== user.id) {
                    continue;
                }

                if (!message.deletable) {
                    continue;
                }

                selected.push(message);
            }

            if (selected.length === 0) {
                await reply("No eligible messages were found.", "warn");
                return;
            }

            deleted = await channel.bulkDelete(selected, true);

        } catch (error) {
            log.error("Purge failed:", error);

            await reply(
                "I could not purge the selected messages!",
                "warn"
            );

            return;
        }

        if (deleted.size === 0) {
            await reply(
                "No messages could be deleted. They may be too old.",
                "warn"
            );

            return;
        }

        let description = `Deleted **${deleted.size}** message(s) in <#${channel.id}>.`;

        if (user) {
            description += `\nTarget: <@${user.id}>`;
        }

        await reply(description);

        try {
            await moderateContainer(
                interaction.client,
                interaction.guildId,
                "info",
                `**Message Purge**\n` +
                `Moderator: <@${interaction.user.id}>\n` +
                description
            );
        } catch (error) {
            log.error("Purge logging failed:", error);
        }
    }
};