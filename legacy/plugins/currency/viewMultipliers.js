const { SlashCommandBuilder } = require("discord.js");
const { balanceCheck, queryMulti, updateMulti } = require("../../functions/currency.js");
const { optOutIntChk } = require("../../functions/optOutIntChk.js");
const { isBlacklisted } = require("../../functions/blacklist.js");
const { server } = require("../../config.js");
const { embed } = require("../../functions/embed.js");

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName("view-multipliers")
        .setDescription("View your active economy multipliers."),

    async execute(interaction) {
        await interaction.deferReply();
        if (await isBlacklisted(interaction.user.id, server) || await optOutIntChk(interaction.user) === -1) {
            return await interaction.editReply({ embeds: [await embed("Multipliers", "Economy unavailable.", null, null)] });
        }

        await balanceCheck(interaction.user);
        const total = await updateMulti(interaction.user);
        const rows = await queryMulti(interaction.user);

        let message = "Total multiplier: " + total.toFixed(4) + "x";
        for (const row of rows) {
            if (row.value <= 0 || row.multi <= 0) {
                continue;
            }
            message += "\n" + row.name + ": " + row.multi + "x";
            if (row.expire == null) {
                message += " (permanent)";
            } else {
                message += " until <t:" + Math.floor(row.expire / 1000) + ":R>";
            }
        }

        await interaction.editReply({ embeds: [await embed("Multipliers", message.slice(0, 4096), null, null)] });
    }
};
