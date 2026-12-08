const { SlashCommandBuilder } = require("discord.js");
const { randomInt } = require("node:crypto");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "shared",

    helpMenu: [
        "- /choose: Randomly chooses between multiple options."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("choose")
        .setDescription("Randomly choose between multiple options.")
        .addStringOption(option =>
            option
                .setName("options")
                .setDescription("Enter your options separated by commas.")
                .setMaxLength(1000)
                .setRequired(true)),

    async execute(interaction) {

        const input = interaction.options.getString("options", true);

        const splitOptions = input.split(",");
        const options = [];

        // Remove empty and duplicate options.
        for (const value of splitOptions) {

            const option = value.trim();

            if (option.length === 0) {
                continue;
            }

            if (options.includes(option)) {
                continue;
            }

            options.push(option);
        }

        if (options.length < 2) {
            await replyContainer(
                interaction,
                "Choose",
                ["Please provide at least two different options separated by commas."],
                "warn"
            );
            return;
        }

        if (options.length > 25) {
            await replyContainer(
                interaction,
                "Choose",
                ["You can provide a maximum of 25 options."],
                "warn"
            );
            return;
        }

        const selected = options[randomInt(options.length)];

        await replyContainer(
            interaction,
            "Choose",
            [
                `**Options:** ${options.join(", ")}`,
                `**Selected:** ${selected}`,
                `-# Selected randomly from ${options.length} options.`
            ],
            "info"
        );
    }
};