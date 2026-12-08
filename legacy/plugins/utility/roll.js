const { SlashCommandBuilder } = require("discord.js");
const { randomInt } = require("node:crypto");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "shared",

    helpMenu: [
        "- /roll: Rolls one or more dice."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("roll")
        .setDescription("Roll one or more dice.")
        .addIntegerOption(option =>
            option
                .setName("sides")
                .setDescription("Number of sides per die. Defaults to 6.")
                .setMinValue(2)
                .setMaxValue(1000000))
        .addIntegerOption(option =>
            option
                .setName("count")
                .setDescription("Number of dice to roll. Defaults to 1.")
                .setMinValue(1)
                .setMaxValue(100)),

    async execute(interaction) {

        let sides = interaction.options.getInteger("sides");
        let count = interaction.options.getInteger("count");

        if (sides === null) {
            sides = 6;
        }

        if (count === null) {
            count = 1;
        }

        const rolls = [];
        let total = 0;

        // Roll each die.
        for (let i = 0; i < count; i++) {

            const roll = randomInt(1, sides + 1);

            rolls.push(roll);
            total += roll;
        }

        const description = [
            `**Dice:** ${count}d${sides}`
        ];

        if (count === 1) {
            description.push(
                `**Result:** ${total}`
            );
        } else {
            description.push(
                `**Rolls:** ${rolls.join(", ")}`,
                `**Total:** ${total}`,
                `**Average:** ${(total / count).toFixed(2)}`
            );
        }

        await replyContainer(
            interaction,
            "Dice Roll",
            description,
            "info"
        );
    }
};