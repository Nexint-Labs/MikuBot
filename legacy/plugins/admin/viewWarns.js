const { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } = require("discord.js");
const { queryModerationCases } = require("../../functions/portableModeration.js");
const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName("viewwarn")
        .setDescription("View warnings or moderation cases.")
        .setContexts(InteractionContextType.Guild)
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addUserOption(option =>
            option.setName("user").setDescription("The user to view.").setRequired(true))
        .addStringOption(option =>
            option.setName("status").setDescription("Case status.")
                .addChoices(
                    { name: "Active Warnings", value: "active" },
                    { name: "Lifted Warnings", value: "lifted" },
                    { name: "All Warnings", value: "all" },
                    { name: "All Cases", value: "cases" }
                ))
        .addIntegerOption(option =>
            option.setName("page").setDescription("Page number.").setMinValue(1)),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
            return await interaction.reply({ content: "Permission denied.", ephemeral: true });
        }
        await interaction.deferReply();
        const user = interaction.options.getUser("user", true);
        const status = interaction.options.getString("status") ?? "active";
        let action = "warn";
        if (status === "cases") {
            action = null;
        }
        const result = await queryModerationCases(interaction, user.id, action);
        if (result.error) {
            return await replyContainer(interaction, "Warnings", [result.desc], "warn");
        }
        const cases = [];
        for (const row of result.cases) {
            if (status === "active" && row.liftedAt !== null) continue;
            if (status === "lifted" && row.liftedAt === null) continue;
            cases.push(row);
        }
        const page = interaction.options.getInteger("page") ?? 1;
        const maxPage = Math.max(1, Math.ceil(cases.length / 5));
        if (page > maxPage) {
            return await replyContainer(interaction, "Warnings", ["Invalid page. Maximum: " + maxPage], "warn");
        }
        const lines = [];
        for (let i = (page - 1) * 5; i < Math.min(page * 5, cases.length); i++) {
            const row = cases[i];
            lines.push("**#" + row.caseId + " — " + row.type + "**");
            lines.push("Reason: " + String(row.reason ?? "No reason.").slice(0, 500));
            lines.push("Moderator: " + row.moderatorId);
            if (row.liftedAt !== null) {
                lines.push("Lifted by: " + row.liftedBy);
            }
        }
        if (!lines.length) {
            lines.push("No matching cases.");
        }
        lines.push("Page " + page + "/" + maxPage);
        await replyContainer(interaction, "Cases for " + user.username, lines, "info");
    }
};
