const { SlashCommandBuilder } = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "shared",

    helpMenu: [
        "- /avatar: Displays a user's avatar."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("avatar")
        .setDescription("View a user's avatar.")
        .addUserOption(option =>
            option
                .setName("user")
                .setDescription("The user whose avatar you want to view.")),

    async execute(interaction) {

        let user = interaction.options.getUser("user");

        if (user === null) {
            user = interaction.user;
        }

        const avatar = user.displayAvatarURL({
            size: 4096
        });

        const description = [
            `**User:** ${user.username}`,
            `[Open Global Avatar](${avatar})`
        ];

        let displayAvatar = avatar;

        // Check for a server-specific avatar.
        if (interaction.inCachedGuild()) {

            const member = await interaction.guild.members
                .fetch(user.id)
                .catch(() => null);

            if (member && member.avatar) {

                const serverAvatar = member.avatarURL({
                    size: 4096
                });

                description.push(
                    `[Open Server Avatar](${serverAvatar})`
                );

                displayAvatar = serverAvatar;
            }
        }

        await replyContainer(
            interaction,
            "Avatar",
            description,
            "info",
            {
                desc: `${user.username}'s avatar`,
                url: displayAvatar
            }
        );
    }
};