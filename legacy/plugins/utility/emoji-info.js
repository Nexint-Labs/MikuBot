const {
    SlashCommandBuilder,
    SnowflakeUtil
} = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "shared",

    helpMenu: [
        "- /emoji-info: Displays information about a custom emoji."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("emoji-info")
        .setDescription("View information about a custom emoji.")
        .addStringOption(option =>
            option
                .setName("emoji")
                .setDescription("The custom Discord emoji.")
                .setRequired(true)),

    async execute(interaction) {

        const input = interaction.options.getString("emoji", true);

        // Parse the custom emoji.
        const match = input.trim().match(
            /^<(a?):([a-zA-Z0-9_]{2,32}):(\d{17,20})>$/
        );

        if (!match) {
            await replyContainer(
                interaction,
                "Emoji Information",
                ["Please provide a valid custom Discord emoji."],
                "warn"
            );
            return;
        }

        const animated = match[1] === "a";
        const name = match[2];
        const id = match[3];

        let extension = "png";
        let animatedText = "No";

        if (animated) {
            extension = "gif";
            animatedText = "Yes";
        }

        const url =
            `https://cdn.discordapp.com/emojis/${id}.${extension}?size=4096`;

        const createdTimestamp = Math.floor(
            SnowflakeUtil.timestampFrom(id) / 1000
        );

        const description = [
            `**Emoji:** ${input}`,
            `**Name:** ${name}`,
            `**ID:** \`${id}\``,
            `**Animated:** ${animatedText}`,
            `**Created:** <t:${createdTimestamp}:F>`,
            `**Raw Emoji:** \`${input}\``,
            `[Open Emoji Image](${url})`
        ];

        // Retrieve additional information if the emoji is cached.
        const emoji = interaction.client.emojis.cache.get(id);

        if (emoji) {

            if (emoji.guild) {
                description.push(
                    `**Server:** ${emoji.guild.name}`
                );
            }

            let available = "No";
            let managed = "No";

            if (emoji.available) {
                available = "Yes";
            }

            if (emoji.managed) {
                managed = "Yes";
            }

            description.push(
                `**Available:** ${available}`,
                `**Managed:** ${managed}`
            );
        }

        await replyContainer(
            interaction,
            "Emoji Information",
            description,
            "info",
            {
                desc: name,
                url: url
            }
        );
    }
};