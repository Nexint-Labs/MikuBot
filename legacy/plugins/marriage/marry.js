const { SlashCommandBuilder } = require("discord.js");
const { propose, getMarriage } = require("../../functions/marriage.js");
const { replyContainer } = require("../../functions/portableReply.js");
const { optOutIntChk } = require("../../functions/optOutIntChk.js");

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName("marriage")
        .setDescription("Manage your marriage.")
        .addSubcommand(sub => sub.setName("status").setDescription("View marriage status.")
            .addUserOption(option => option.setName("user").setDescription("User to view.")))
        .addSubcommand(sub => sub.setName("accept").setDescription("Accept a marriage proposal.")
            .addUserOption(option => option.setName("user").setDescription("The proposer.").setRequired(true))),

    async execute(interaction) {
        await interaction.deferReply();
        if (await optOutIntChk(interaction.user) === -1) {
            return await replyContainer(interaction, "Marriage", ["You have opted out."], "warn");
        }
        const sub = interaction.options.getSubcommand();
        const target = interaction.options.getUser("user") ?? interaction.user;
        if (sub === "accept") {
            const result = await propose(interaction.user, target, true);
            let type = "info";
            if (result.error) type = "warn";
            return await replyContainer(interaction, "Marriage", [result.desc], type);
        }
        if (await optOutIntChk(target) === -1) {
            return await replyContainer(interaction, "Marriage", ["This user has opted out."], "warn");
        }
        const row = await getMarriage(target.id);
        if (!row) {
            return await replyContainer(interaction, "Marriage", ["This user is not married."], "info");
        }
        await replyContainer(interaction, "Marriage", [
            "<@" + row.userId + "> and <@" + row.partnerId + "> are married!",
            "Since <t:" + Math.floor(row.date / 1000) + ":F>."
        ], "info");
    }
};
