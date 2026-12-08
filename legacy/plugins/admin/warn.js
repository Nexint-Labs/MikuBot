
const { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder, MessageFlags } = require('discord.js');
const { checkPerms } = require('../../functions/permissionCheck.js');
const { replyContainer } = require("../../functions/portableReply.js");
const { containerMaker } = require('../../functions/portableModeration.js');
const { moderateContainer } = require('../../functions/portableModeration.js');
const { createModerationCase } = require('../../functions/portableModeration.js');
const { getUsername } = require('../../functions/getUsername.js');

module.exports = {
    module: "mod",

    helpMenu: [
        `- /warn: Warns a member.`
    ],

	cooldown: 5,
	data: new SlashCommandBuilder()
		.setName('warn')
		.setDescription('Warn a member!')
		.addUserOption(option =>
			option
				.setName('user')
				.setRequired(true)
				.setDescription('The user to warn.'))
		.addStringOption(option =>
			option
				.setName('reason')
				.setDescription('The warn reason.'))
		.setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
		.setContexts(InteractionContextType.Guild),
	async execute(interaction) {
		const targetUser = interaction.options.getUser("user", true);
		const targetMember =
			interaction.options.getMember("user") ??
			await interaction.guild.members.fetch(targetUser.id).catch(() => null);
		let reason;
		if (interaction.options.getString('reason') == null) {
			reason = "No reason given.";
		} else {
			reason = interaction.options.getString('reason');
		}

		const perms = await checkPerms(interaction, "warn", targetUser, targetMember);
		if (perms.error) {
			await replyContainer(interaction, "Warns", [perms.desc], "warn");
			return;
		}

		const result = await createModerationCase(interaction, "warn", targetUser.id, reason);

		if (result.error) {
			await replyContainer(interaction, "Warns", [`An error happened while trying to warn ${getUsername(targetUser)}.\nError: ${result.desc}`], "warn");
			return;
		}

		const container = await containerMaker(interaction, reason, "warn");
		try {
			await targetUser.send({
				embeds: [container]
			});
		} catch (error) {
			await moderateContainer(interaction.client, interaction.guild.id, "info", `I tried warning ${getUsername(targetUser)}, but I could not DM them!`);
		}

		await replyContainer(interaction, "Warns", [`Warned ${getUsername(targetUser)}\nReason: ${reason}.\nCase ID: #${result.case.caseId}`], "warn");
		await moderateContainer(interaction.client, interaction.guild.id, "warn", `${reason}.`, null, interaction.user, targetUser, result.case.caseId);
	},
};
