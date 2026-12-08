const { SlashCommandBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { robUser, expGain } = require('../../functions/currency.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { dmNotify } = require('../../functions/notify.js');
const { embed } = require('../../functions/embed.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { devMode, devMsg } = require('../../config.js');
const { robAmount } = require('./config.js')

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

module.exports = {
	cooldown: 30,
	data: new SlashCommandBuilder()
		.setName('rob')
		.setDescription('Steal someone\'s coins. Costs 1000 coins to attempt to steal.')
		.addUserOption(option =>
			option
				.setName('user')
				.setRequired(true)
				.setDescription('The person to steal from.')),
	async execute(interaction) {

		// defer
		const response = await interaction.deferReply({
			withResponse: true,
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

		// make sure you can actually steal
		let guildMember = interaction.options.getUser("user");
		if (guildMember.id == interaction.user.id) {
			let userEmbed = await embed("Rob", "You can't steal from yourself.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		if (guildMember.bot) {
			let userEmbed = await embed("Rob", "You can't steal from bots.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		let value = await optOutIntChk(guildMember);
		if (value == -1) {
			let userEmbed = await embed("Rob", "This person is opted out. Balance commands will not work.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		value = await optOutIntChk(interaction.user);
		if (value == -1) {
			let userEmbed = await embed("Rob", "You are opted out. Balance commands will not work.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// set variables up
		const robbery = await robUser(interaction.user, guildMember, robAmount, false);
        if (robbery.error) {
            await interaction.editReply({ embeds: [await embed("Rob", robbery.error, null, null)] });
            return;
        }

        const { balanceUser, balanceRobbed, addedCoins, rng } = robbery;
        let userEmbed = await embed("Rob", `Robbing ${guildMember.displayName} <a:typing1461349746945032276:1461349746945032276>`, null, null);
        await interaction.editReply({ embeds: [userEmbed] });
        await delay(3000);

        let msg;
        if (rng < 0.5) {
            msg = `You tried stealing from ${guildMember.displayName}, but failed. They will be notified of your attempt.`;
        } else if (rng < 0.9) {
            msg = `You stole from ${guildMember.displayName} and made ${(await abbrevBalance(addedCoins)).displayValue} coins.\nYour new balance: ${(await abbrevBalance(balanceUser.value)).displayValue} coins.`;
        } else {
            msg = `You stole ALL OF ${guildMember.displayName} COINS LOL and made ${(await abbrevBalance(addedCoins)).displayValue} coins.\nYour new balance: ${(await abbrevBalance(balanceUser.value)).displayValue} coins.`;
        }

        let level = await expGain(interaction.user);
		if (level > 0) {
			msg += `\n\nYou gained an additional level! Your level is now ${level}`;
		}
		if (devMode) {
			msg += "\n-# " + devMsg;
		}
		msg += "\n-# Legal disclaimer: **I do not endorse actual crimes.**";

		// analytics tracking
		addCommandsUsed(interaction.user);

		// send message
		userEmbed = await embed("Rob", msg, null, null);
		await interaction.editReply({
			embeds: [userEmbed],
			withReply: true
		});
		let coins = await abbrevBalance(addedCoins);
		let result;
		if (coins.value == 0) {
			result = await dmNotify(guildMember, `${interaction.user.displayName} tried robbing you in the channel ${response.resource.message.url}, but failed.\nYour new balance: ${(await abbrevBalance(balanceRobbed.value)).displayValue} coins.`, null, null);
		} else {
			result = await dmNotify(guildMember, `${interaction.user.displayName} has robbed you of ${coins.displayValue} coins in the channel ${response.resource.message.url}.\nYour new balance: ${(await abbrevBalance(balanceRobbed.value)).displayValue} coins.`, null, null);
		}
		if (result !== 0 && result?.code !== 50007) {
            console.error("Robbery notification failed:", result);
        }
	},
};