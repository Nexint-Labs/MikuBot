const { SlashCommandBuilder } = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "shared",

    helpMenu: [
        "- /banner: Displays a user's profile banner."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("banner")
        .setDescription("View a user's profile banner.")
        .addUserOption(option =>
            option
                .setName("user")
                .setDescription("The user whose banner you want to view.")),

    async execute(interaction) {

        let user = interaction.options.getUser("user");

        if (user === null) {
            user = interaction.user;
        }

        await interaction.deferReply();

        // Fetch the user to retrieve their banner.
        try {
            user = await interaction.client.users.fetch(user.id, {
                force: true
            });
        } catch (error) {
            await replyContainer(
                interaction,
                "Banner",
                ["Failed to retrieve this user's profile."],
                "warn"
            );
            return;
        }

        const banner = user.bannerURL({
            size: 4096
        });

        if (!banner) {
            await replyContainer(
                interaction,
                "Banner",
                [`${user.username} does not have a profile banner.`],
                "info"
            );
            return;
        }

        const description = [
            `**User:** ${user.username}`,
            `[Open Profile Banner](${banner})`
        ];

        await replyContainer(
            interaction,
            "Banner",
            description,
            "info",
            {
                desc: `${user.username}'s banner`,
                url: banner
            }
        );
    }
};