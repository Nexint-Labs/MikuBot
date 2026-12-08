
const { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder, MessageFlags } = require('discord.js');
const { checkPerms } = require("../../functions/permissionCheck.js");
const { replyContainer } = require("../../functions/portableReply.js");
const { containerMaker } = require("../../functions/portableModeration.js");
const { moderateContainer } = require("../../functions/portableModeration.js");
const { createModerationCase } = require("../../functions/portableModeration.js");
const { calcDuration } = require('../../functions/calcDuration.js');
const { getUsername } = require('../../functions/getUsername.js');

module.exports = {
    module: "mod",

    helpMenu: [
        `- /mute: Mutes someone.`
    ],

	cooldown: 5,
	data: new SlashCommandBuilder()
		.setName('mute')
		.setDescription('Mute (timeout) a member!')
		.addUserOption(option =>
			option
				.setName('user')
				.setRequired(true)
				.setDescription('The user to mute.'))
		.addStringOption(option =>
			option
				.setName("duration")
				.setRequired(true)
				.setDescription("Duration (e.g. 30s, 15m, 2h, 7d, max 28d)")
				.setMaxLength(20)
		)
		.addStringOption(option =>
			option
				.setName('reason')
				.setDescription('The mute reason.'))
		.setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
		.setContexts(InteractionContextType.Guild),
	async execute(interaction) {
		// interaction.user is the object representing the User who ran the command
		// interaction.member is the GuildMember object, which represents the user in the specific guild
		const targetUser = interaction.options.getUser("user", true);
		const durationInput = interaction.options.getString("duration", true);
		const targetMember =
			interaction.options.getMember("user") ??
			await interaction.guild.members.fetch(targetUser.id).catch(() => null);
		let reason;
		if (interaction.options.getString('reason') == null) {
			reason = "No reason given.";
		} else {
			reason = interaction.options.getString('reason');
		}

		const perms = await checkPerms(interaction, "mute", targetUser, targetMember);
		if (perms.error) {
			await replyContainer(interaction, "Mute", [perms.desc], "mute");
			return;
		}

		// Validate the duration.
		const duration = calcDuration(durationInput);

		if (duration === null) {
			await replyContainer(interaction, "Mute", ["Invalid duration. Examples: 30s, 15m, 2h, 7d. Maximum: 28 days."], "mute");
			return;
		}

		// Notify the user.
		const container = await containerMaker(interaction, `${reason}\nDuration: ${durationInput}`, "mute");
		try {
			await targetUser.send({
				embeds: [container],
				
			});
		} catch (error) {
			await moderateContainer(interaction.client, interaction.guild.id, "info", `I tried muting ${getUsername(targetUser)}, but I could not DM them!`);
		}

		// Apply the timeout.
		try {
			await targetMember.timeout(duration * 1000, reason);
		} catch (error) {
			await replyContainer(interaction, "Mute", [`Failed to mute ${getUsername(targetUser)}: ${error.message}`], "mute");
			return;
		}

		// Create the moderation case.
		const result = await createModerationCase(interaction, "mute", targetUser.id, `${reason} | Duration: ${durationInput}`);

		if (result.error) {
			await replyContainer(interaction, "Mute", [`${getUsername(targetUser)} was timed out for ${durationInput}, but the moderation case could not be saved.\nReason: ${reason}.`], "mute");
		} else {
			await replyContainer(interaction, "Mute", [`Muted ${getUsername(targetUser)} for ${durationInput}.\nReason: ${reason}.\nCase ID: #${result.case.caseId}`], "mute");
		}

		// Confirm the action.
		await moderateContainer(interaction.client, interaction.guildId, "mute", `${reason}\nDuration: ${durationInput}`, null, interaction.user, targetUser, result.error ? null : result.case.caseId);
	},
};
