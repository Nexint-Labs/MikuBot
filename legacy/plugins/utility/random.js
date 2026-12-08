const { SlashCommandBuilder } = require("discord.js");
const { randomInt } = require("node:crypto");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "shared",

    helpMenu: [
        "- /random: Generates a random integer within a specified range."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("random")
        .setDescription("Generate a random integer.")
        .addIntegerOption(option =>
            option
                .setName("min")
                .setDescription("Minimum value. Defaults to 1.")
                .setMinValue(-1000000000)
                .setMaxValue(1000000000))
        .addIntegerOption(option =>
            option
                .setName("max")
                .setDescription("Maximum value. Defaults to 100.")
                .setMinValue(-1000000000)
                .setMaxValue(1000000000)),

    async execute(interaction) {

        let min = interaction.options.getInteger("min");
        let max = interaction.options.getInteger("max");

        if (min === null) {
            min = 1;
        }

        if (max === null) {
            max = 100;
        }

        // Validate the range.
        if (min > max) {
            await replyContainer(
                interaction,
                "Random Number",
                ["The minimum value cannot be greater than the maximum value."],
                "warn"
            );
            return;
        }

        const result = randomInt(min, max + 1);

        await replyContainer(
            interaction,
            "Random Number",
            [
                `**Minimum:** ${min.toLocaleString("en-US")}`,
                `**Maximum:** ${max.toLocaleString("en-US")}`,
                `**Result:** ${result.toLocaleString("en-US")}`
            ],
            "info"
        );
    }
};