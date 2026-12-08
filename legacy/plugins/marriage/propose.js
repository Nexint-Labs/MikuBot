const { SlashCommandBuilder } = require("discord.js");
const { propose, getProposals, cancelProposal } = require("../../functions/marriage.js");
const { replyContainer } = require("../../functions/portableReply.js");
const { optOutIntChk } = require("../../functions/optOutIntChk.js");

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName("propose")
        .setDescription("Manage marriage proposals.")
        .addSubcommand(sub => sub.setName("send").setDescription("Propose to someone.")
            .addUserOption(option => option.setName("user").setDescription("The user to propose to.").setRequired(true)))
        .addSubcommand(sub => sub.setName("cancel").setDescription("Cancel your outgoing proposal."))
        .addSubcommand(sub => sub.setName("incoming").setDescription("View incoming proposals."))
        .addSubcommand(sub => sub.setName("outgoing").setDescription("View your outgoing proposal.")),

    async execute(interaction) {
        await interaction.deferReply();
        if (await optOutIntChk(interaction.user) === -1) {
            return await replyContainer(interaction, "Proposal", ["You have opted out."], "warn");
        }

        const subcommand = interaction.options.getSubcommand();
        if (subcommand === "send") {
            const target = interaction.options.getUser("user", true);
            const result = await propose(interaction.user, target);
            let type = "info";
            if (result.error) type = "warn";
            return await replyContainer(interaction, "Proposal", [result.desc], type);
        }
        if (subcommand === "cancel") {
            await cancelProposal(interaction.user.id);
            return await replyContainer(interaction, "Proposal", ["Outgoing proposal cancelled."], "info");
        }

        const proposals = await getProposals(interaction.user.id, subcommand === "incoming");
        const lines = [];
        for (const row of proposals) {
            let userId = row.receiveId;
            if (subcommand === "incoming") userId = row.proposeId;
            lines.push("<@" + userId + "> — expires <t:" + Math.floor(row.expiresAt / 1000) + ":R>");
        }
        if (!lines.length) lines.push("No active proposals.");
        await replyContainer(interaction, "Proposals", lines, "info");
    }
};
