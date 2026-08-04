const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { miscCheck } = require('../../functions/currency.js');
const { dmNotify } = require('../../functions/notify.js');
const { embed } = require('../../functions/embed.js');
const { addCommandsUsed } = require('../../functions/usageData.js');

module.exports = {
	cooldown: 86400,
	data: new SlashCommandBuilder()
		.setName('rob-toggle')
		.setDescription('Toggle opt in or opt out of being robbed.')
		.addStringOption(option =>
			option
				.setName('opt-out')
				.setDescription('Do you want robbing functions?')
				.setRequired(true)
				.addChoices(
					{ name: 'Yes', value: 'true' },
					{ name: 'No', value: 'false' },
				)),
	async execute(interaction) {
		// defer reply
		await interaction.deferReply({
			flags: MessageFlags.Ephemeral,
		});

        const { isBlacklisted } = require('../../functions/blacklist.js');
        const { server } = require('../../config.js');
        if (await isBlacklisted(interaction.user.id, server)) {
            let msg = await embed("Warning", "You have been blacklisted from all Nexint services.", null, null);
            await interaction.editReply({
                embeds: [msg]
            });
            return;
        }

		// member related stuff
		let guildMember = interaction.user;
		let value = await optOutIntChk(guildMember);
        if (value == -1) {
            let userEmbed = await embed("Rob Toggle", "You are opted out. Balance commands will not work.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }
		let miscUser = await miscCheck(guildMember);

		// opt out?
		let msg;
		switch (interaction.options.getString("opt-out")) {
			case "true":
				miscUser.robbable = false;
				msg = 'You have opted out of being robbed.\n-# Note that you cannot rob others.'
				break;
			case "false":
				miscUser.robbable = true;
				msg = 'You have opted into being robbed.\n-# You can now be robbed.'
				break;
		}
		miscUser.save();

		// analytics
		addCommandsUsed(interaction.user);

		// send reply
		let userEmbed = await embed("Rob Toggle", msg, null, null);
		await interaction.editReply({
			embeds: [userEmbed],
			flags: MessageFlags.Ephemeral
		});
		let result = await dmNotify(guildMember, msg, null, null);
		if (result !== 0 && result.rawError.message != "Cannot send messages to this user") {
			console.log(result);
		}
	},
};