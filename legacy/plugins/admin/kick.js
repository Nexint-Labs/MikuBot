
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
        `- /kick: Kicks someone.`
    ],

	cooldown: 5,
	data: new SlashCommandBuilder()
		.setName('kick')
		.setDescription('Kick a member!')
		.addUserOption(option =>
			option
				.setName('user')
				.setRequired(true)
				.setDescription('The user to kick.'))
		.addStringOption(option =>
			option
				.setName('reason')
				.setDescription('The kick reason.'))
		.setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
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

		const perms = await checkPerms(interaction, "kick", targetUser, targetMember);
		if (perms.error) {
			await replyContainer(interaction, "Kicks", [perms.desc], "kick");
			return;
		}

		const container = await containerMaker(interaction, reason, "kick");
		try {
			await targetUser.send({
				embeds: [container],
				
			});
		} catch (error) {
			await moderateContainer(interaction.client, interaction.guild.id, "info", `I tried kicking ${getUsername(targetUser)}, but I could not DM them!`);
		}

		try {
			await targetMember.kick(reason);
		} catch (error) {
			await replyContainer(interaction, "Kicks", [`Failed to kick user ${getUsername(targetUser)}: ${error.message}`], "kick");
			return;
		}

		const result = await createModerationCase(interaction, "kick", targetUser.id, reason);

		if (result.error) {
			await replyContainer(interaction, "Kicks", [`${getUsername(targetUser)} was kicked, but the moderation case could not be saved.\nError: ${result.desc}`], "kick");
		} else {
			await replyContainer(interaction, "Kicks", [`Kicked member ${getUsername(targetUser)}\nReason: ${reason}.\nCase ID: #${result.case.caseId}`], "kick");
		}

		await moderateContainer(interaction.client, interaction.guild.id, "kick", `${reason}.`, null, interaction.user, targetUser, result.error ? null : result.case.caseId);
	},
};
