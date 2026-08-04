const { SlashCommandBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { balanceCheck, miscCheck, expGain } = require('../../functions/currency.js');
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
		let balanceUser = await balanceCheck(interaction.user);
		let balanceRobbed = await balanceCheck(guildMember);
		let miscRobbed = await miscCheck(guildMember);
		let rng = Math.random();

		// more checks to make sure you can actually rob them
		if ((await miscCheck(interaction.user)).robbable == false) {
			let userEmbed = await embed("Rob", "You have opted out from being robbed. This command does not work for you.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		if (miscRobbed.robbable == false) {
			let userEmbed = await embed("Rob", "This user has opted out from being robbed.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		if (balanceRobbed.value == 0) {
			let userEmbed = await embed("Rob", "You can't steal from anyone who has 0 coins", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		// rob protection
		if (Math.floor(Date.now() / 1000) - miscRobbed.lastRobbed < 86400) {
			let nextSteal = Number(miscRobbed.lastRobbed) + 86400;
			let userEmbed = await embed("Rob", `This user has already been stolen from in the past day. You may rob them again <t:${nextSteal}:R>.`, null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		if (balanceUser.value < robAmount) {
			let userEmbed = await embed("Rob", "You have insufficient funds to perform this action.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// start robbing
		balanceUser.value -= robAmount;
		let userEmbed = await embed("Rob", `Robbing ${guildMember.displayName} <a:typing1461349746945032276:1461349746945032276>`, null, null);
		await interaction.editReply({
			embeds: [userEmbed]
		});
		await delay(3000);
		let addedCoins = 0;
		let msg;
		if (rng < 0.5) {

			// fail rob
			balanceRobbed.value += robAmount;
			msg = `You tried stealing from ${guildMember.displayName}, but failed. They will be notified of your attempt.`
		} else if (rng < 0.9) {

			// partial rob
			addedCoins = Math.floor(balanceRobbed.value / (4 + (Math.random() * 6))); // 10-25% of money gone lol
			balanceUser.value += addedCoins + robAmount;
			balanceRobbed.value -= addedCoins;
			await balanceUser.save();
			await balanceRobbed.save();
			msg = `You stole from ${guildMember.displayName} and made ${(await abbrevBalance(addedCoins)).displayValue} coins.\nYour new balance: ${(await abbrevBalance(balanceUser.value)).displayValue} coins.`
			miscRobbed.lastRobbed = Math.floor(Date.now() / 1000);
		} else {

			// successful rob
			addedCoins = balanceRobbed.value; // ALL OF UR MONEY GONE LOL
			balanceUser.value += addedCoins + robAmount;
			balanceRobbed.value -= addedCoins;
			await balanceUser.save();
			await balanceRobbed.save();
			msg = `You stole ALL OF ${guildMember.displayName} COINS LOL and made ${(await abbrevBalance(addedCoins)).displayValue} coins.\nYour new balance: ${(await abbrevBalance(balanceUser.value)).displayValue} coins.`
			miscRobbed.lastRobbed = Math.floor(Date.now() / 1000);
		}
		await miscRobbed.save();

		// level gain
		let level = await expGain(guildMember);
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
			result = await dmNotify(guildMember, `${interaction.user.displayName} tried robbing you in the channel ${response.url}, but failed.\nYour new balance: ${(await abbrevBalance(balanceRobbed.value)).displayValue} coins.`, null, null);
		} else {
			result = await dmNotify(guildMember, `${interaction.user.displayName} has robbed you of ${coins.displayValue} coins in the channel ${response.url}.\nYour new balance: ${(await abbrevBalance(balanceRobbed.value)).displayValue} coins.`, null, null);
		}
		if (result !== 0 && result.rawError.message != "Cannot send messages to this user") {
			console.log(result);
		}
	},
};