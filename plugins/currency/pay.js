const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { balanceCheck } = require('../../functions/currency.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { embed } = require('../../functions/embed.js');
const { dmNotify } = require('../../functions/notify.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { devMode, devMsg } = require('../../config.js');

const Sequelize = require('sequelize');

const sequelize = new Sequelize('database', 'user', 'password', {
	host: 'localhost',
	dialect: 'sqlite',
	logging: false,
	// SQLite only
	storage: 'database.sqlite',
});

const currency = new Sequelize('database', 'user', 'password', {
	host: 'localhost',
	dialect: 'sqlite',
	logging: false,
	// SQLite only
	storage: 'currency.sqlite',
});

module.exports = {
	cooldown: 5,
	data: new SlashCommandBuilder()
		.setName('pay')
		.setDescription('Pay a specific user.')
		.addUserOption(option =>
			option
				.setName('user')
				.setRequired(true)
				.setDescription('The person\'s balance to send to.'))
		.addIntegerOption(option =>
			option
				.setName('coins')
				.setDescription('The coin amount to transfer.'))
		.addIntegerOption(option =>
			option
				.setName('zeros')
				.setDescription('The amount of zeroes behind.'))
		.addStringOption(option =>
			option
				.setName('all')
				.setDescription('Deposit all coins?')
				.addChoices(
					{ name: 'True', value: 'true' },
				)),
	async execute(interaction) {

		// defer reply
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

		// opt-out check
		let guildMember = interaction.options.getUser("user");
		let value = await optOutIntChk(guildMember);
		if (value == -1) {
			let userEmbed = await embed("Payment", "This person is opted out. Balance commands will not work.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		value = await optOutIntChk(interaction.user);
		if (value == -1) {
			let userEmbed = await embed("Payment", "You are opted out. Balance commands will not work", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// check if payment is valid
		if (guildMember.id == interaction.user.id) {
			let userEmbed = await embed("Payment", "You can't send money to yourself.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		let newBalanceUser = await balanceCheck(guildMember);
		let oldBalanceUser = await balanceCheck(interaction.user);
		let transfer;
		if (interaction.options.getInteger("zeros") === null) {
			transfer = interaction.options.getInteger("coins");
		} else {
			transfer = interaction.options.getInteger("coins") * Math.pow(10, interaction.options.getInteger("zeros"));
		}
		if (interaction.options.getString("all") === "true") {
			transfer = oldBalanceUser.value;
		}
		if (transfer === null || isNaN(transfer)) {
			transfer = 0;
		}
		if (transfer > oldBalanceUser.value) {
			let userEmbed = await embed("Payment", "You have insufficient funds to perform this action.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// check if trying to withdraw less than 0 coins
		if (transfer <= 0) {
			let userEmbed = await embed("Payment", `Please give ${guildMember.displayName} a positive amount of money.`, null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// Confirm / deny
		const confirm = new ButtonBuilder()
			.setCustomId('confirm')
			.setLabel('Confirm')
			.setStyle(ButtonStyle.Success);
		const cancel = new ButtonBuilder()
			.setCustomId('cancel')
			.setLabel('Cancel')
			.setStyle(ButtonStyle.Secondary);

		const row = new ActionRowBuilder()
			.addComponents(cancel, confirm);

        // send embed
		let userEmbed = await embed("Payment", `Are you sure you want to send ${guildMember.username} ${(await abbrevBalance(transfer)).displayValue} coins?\nYou have ${(await abbrevBalance(oldBalanceUser.value)).displayValue} coins.`, null, null);
		await interaction.editReply({
			embeds: [userEmbed],
			components: [row],
			withResponse: true,
		});

        // await user interaction
		const collectorFilter = i => i.user.id === interaction.user.id;
		try {
			const confirmation = await response.resource.message.awaitMessageComponent({ filter: collectorFilter, time: 30_000 });

			// Check if confirmed or not
			if (confirmation.customId === 'confirm') {

				// Perform action
				oldBalanceUser.value -= transfer;
				newBalanceUser.value += transfer;
				await oldBalanceUser.save();
				await newBalanceUser.save();
				transfer = await abbrevBalance(transfer);

				// Build message
				let msg = `Gave ${newBalanceUser.name} ${transfer.displayValue} coins.\nYour new balance: ${(await abbrevBalance(oldBalanceUser.value)).displayValue} coins.\nTheir new balance: ${(await abbrevBalance(newBalanceUser.value)).displayValue} coins.`;
				if (devMode) {
					msg += "\n-# " + devMsg;
				}

				// Analytics
				addCommandsUsed(interaction.user);

				// Send message + dmNotify
				userEmbed = await embed("Payment", msg, null, null);
				await confirmation.update({
					embeds: [userEmbed],
					components: [],
					withResponse: true,
				});
				let result = await dmNotify(guildMember, `${interaction.user.displayName} has sent you ${transfer.displayValue} coins in the channel ${response.resource.message.url}!\nYour new balance: ${(await abbrevBalance(newBalanceUser.value)).displayValue} coins.`, null, null)
				if (result !== 0 && result.rawError.message != "Cannot send messages to this user") {
					throw result;
				}
			} else if (confirmation.customId === 'cancel') {

				// Cancel payment
				userEmbed = await embed("Payment", "Payment cancelled.", null, null);
				await confirmation.update({
					embeds: [userEmbed],
					components: [],
				});
			}
		} catch (error) {

            // Interaction Collector Errors
			if (error.name.toLowerCase().includes("[InteractionCollectorError]".toLowerCase())) {

                // Cancel item payment when confirmation not received
				userEmbed = await embed("Payment", "Confirmation not received within 30 seconds, cancelling.", null, null);
				await interaction.editReply({
					embeds: [userEmbed],
					components: [],
				});
			} else if (error.name != "Unknown interaction") {
                console.log(error.name);
                throw error;
            }
		}
	},
};