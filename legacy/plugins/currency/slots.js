const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { balanceCheck, expGain, transferAmount, settleGame } = require('../../functions/currency.js');
const { embed } = require('../../functions/embed.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { devMode, devMsg, typeEmoji, devID } = require('../../config.js');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

module.exports = {
	cooldown: 5,
	data: new SlashCommandBuilder()
		.setName('slots')
		.setDescription('Pull a slot machine with coins (with REALLY terrible odds).')
		.addIntegerOption(option =>
			option
				.setName('coins')
				.setDescription('The coin amount to gamble.'))
		.addIntegerOption(option =>
			option
				.setName('zeros')
				.setDescription('The amount of zeroes behind.'))
		.addStringOption(option =>
			option
				.setName('all')
				.setDescription('Gamble all coins?')
				.addChoices(
					{ name: 'True', value: 'true' },
				)),
	async execute(interaction) {
		let guildMember = interaction.user;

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

		// slots opt out check
		let value = await optOutIntChk(guildMember);
		if (value == -1) {
			let userEmbed = await embed("Slots", "You are opted out. Balance commands will not work.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// find the balance
		let balanceUser = await balanceCheck(guildMember);
		let addedCoins = transferAmount(
            interaction.options.getInteger("coins"),
            interaction.options.getInteger("zeros"),
            interaction.options.getString("all") === "true",
            balanceUser.value
        );
        if (!Number.isFinite(addedCoins)) {
            addedCoins = 0;
        }

		// checks and slots values
		let slotValues = [":tangerine:", ":dollar:", ":fire:", ":heart:", ":gem:"];
		let multipliers = [3, 5, 3, 4, 10,];
		if (addedCoins <= 0) {
			let userEmbed = await embed("Slots", "Coin value must be positive.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		if (addedCoins > balanceUser.value) {
			let userEmbed = await embed("Slots", "You have insufficient funds to perform this action.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// shortened?
		let shortened = true;

		// Slots logic
		let rng = Math.random();
		let slots = [];
		let slotLength = 3;
		for (let i = 0; i < slotLength; i++) {
			slots.push(Math.floor(Math.random() * slotValues.length));
		}
		let slotValue = slots[0];
		let reward = true;
		for (let i = 1; i < slotLength; i++) {
			if (slotValue != slots[i]) {
				if ((new Set(slots)).size !== slots.length) {
					multipliers[slotValue] = 1.5;
				} else {
					reward = false;
				}
			}
		}
		let change = -addedCoins;
        if (reward) {
            change += addedCoins * multipliers[slotValue];
        }
        const settlement = await settleGame(guildMember, addedCoins, change);
        if (settlement.error) {
            await interaction.editReply({ embeds: [await embed("Slots", settlement.error, null, null)] });
            return;
        }
        balanceUser = settlement.account;

		// artificial delay to make it look interesting
		let userEmbed = await embed("Slots", `Rolling ${(await abbrevBalance(Math.abs(addedCoins))).displayValue} coins\n\n[${typeEmoji}][${typeEmoji}][${typeEmoji}]`, null, null);
		await interaction.editReply({
			embeds: [userEmbed]
		});
		await delay(3000);
		addedCoins = await abbrevBalance(addedCoins);
		let newCoinAmt = await abbrevBalance(balanceUser.value);
		let level = await expGain(guildMember);

		// build message
		const embedBuild = async function () {

			// Prepare message
			let msg = "";
			if (shortened) {
				msg = `You decided to coinflip ${addedCoins.displayValue} coins and got:\n\n`
				for (let i = 0; i < slotLength; i++) {
					msg += `[${slotValues[slots[i]]}]`
				}
				if (reward) {
					msg += `\n\nmaking ${multipliers[slotValue]}x your coins.\nYour updated balance: ${newCoinAmt.displayValue} coins.`
				} else {
					msg += `\n\nlosing all of your coins.\nYour updated balance: ${newCoinAmt.displayValue} coins.`
				}
			} else {
				msg = `You decided to coinflip ${addedCoins.value} coins and got got:\n\n`
				for (let i = 0; i < slotLength; i++) {
					msg += `[${slotValues[slots[i]]}]`
				}
				if (reward) {
					msg += `\n\nmaking ${multipliers[slotValue]}x your coins.\nYour updated balance: ${newCoinAmt.value} coins.`
				} else {
					msg += `\n\nlosing all of your coins.\nYour updated balance: ${newCoinAmt.value} coins.`
				}
			}
			if (level > 0) {
				msg += `\n\nYou gained an additional level! Your level is now ${level}`;
			}
			if (devMode) {
				msg += "\n-# " + devMsg;
			}
			msg += "\n\n-# Legal disclaimer: **I do not endorse underage gambling. Use this command responsibly.**";

			// return embed
			return await embed("Slots", msg, null, null);
		}

		// embed
		userEmbed = await embedBuild();

		// analytics
		addCommandsUsed(interaction.user);

		// row builder
		const rowBuild = async function () {

			// Build storefront
			let rows = new ActionRowBuilder();
			if (shortened) {
				rows.addComponents(
					new ButtonBuilder()
						.setCustomId("short")
						.setLabel('Short? ✔')
						.setStyle(ButtonStyle.Success)
				);
			} else {
				rows.addComponents(
					new ButtonBuilder()
						.setCustomId("short")
						.setLabel('Short? ❌')
						.setStyle(ButtonStyle.Danger)
				);
			}
			return rows;
		}
		let row = await rowBuild();

		// send reply
		await interaction.editReply({
			embeds: [userEmbed],
			components: [row],
		});

		// balance refresh function
		const balRefresh = async function () {
			const collectorFilter = i => i.user.id === interaction.user.id;
			try {
				const confirmation = await response.resource.message.awaitMessageComponent({ filter: collectorFilter, time: 120_000 });

				// Toggle short
				if (confirmation.customId == "short") {
					shortened = !shortened;
					row = await rowBuild();
					userEmbed = await embedBuild();
					await confirmation.update({
						embeds: [userEmbed],
						components: [row],
						withResponse: true,
						withReply: true
					})
					await balRefresh();
					return;
				}
				return;
			} catch (error) {

				// Interaction Collector Errors
				if (error.name.toLowerCase().includes("[InteractionCollectorError]".toLowerCase())) {
					if (response.resource.message.components[0] !== undefined) {
						// Map over the components in the action row and disable each one
						const disabledComponents = response.resource.message.components[0].components.map(component => {
							// Use the ButtonBuilder.from() method to create a mutable button object from the existing data
							return ButtonBuilder.from(component.data).setDisabled(true);
						});

						// Create a new ActionRowBuilder with the now-disabled buttons
						const updatedRow = new ActionRowBuilder().addComponents(disabledComponents);

						try {
							await interaction.editReply({
								components: [updatedRow]
							});
						} catch { }
					}
				} else if (error.name != "Unknown interaction") {
					console.log(error.name);
					throw error;
				}
			}
		}

		await balRefresh();
	},
};