const { SlashCommandBuilder } = require("discord.js");
const { getMarriage, divorce } = require("../../functions/marriage.js");
const { confirm } = require("../../functions/legacyConfirm.js");
const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName("divorce")
        .setDescription("End your marriage."),

    async execute(interaction) {
        await interaction.deferReply();
        const row = await getMarriage(interaction.user.id);
        if (!row) {
            return await replyContainer(interaction, "Divorce", ["You are not married."], "info");
        }
        if (!await confirm(interaction, "Are you sure you want to end your current marriage?")) {
            return await interaction.editReply({ content: "Divorce cancelled.", components: [] });
        }
        const result = await divorce(interaction.user.id, row.partnerId, row.date);
        if (result) {
            await interaction.editReply({ content: "Your marriage has been dissolved.", components: [] });
        } else {
            await interaction.editReply({ content: "Your marriage changed while you were confirming. Please try again.", components: [] });
        }
    }
};
