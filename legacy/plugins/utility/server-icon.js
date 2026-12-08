const {
    SlashCommandBuilder,
    InteractionContextType
} = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "shared",

    helpMenu: [
        "- /server-icon: Displays the server's icon."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("server-icon")
        .setDescription("View the server's icon.")
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {

        const guild = interaction.guild;

        if (!guild) {
            await replyContainer(
                interaction,
                "Server Icon",
                ["Could not retrieve server information."],
                "warn"
            );
            return;
        }

        const icon = guild.iconURL({
            size: 4096
        });

        if (!icon) {
            await replyContainer(
                interaction,
                "Server Icon",
                ["This server does not have an icon."],
                "info"
            );
            return;
        }

        const description = [
            `**Server:** ${guild.name}`,
            `[Open Server Icon](${icon})`
        ];

        await replyContainer(
            interaction,
            "Server Icon",
            description,
            "info",
            {
                desc: `${guild.name}'s icon`,
                url: icon
            }
        );
    }
};