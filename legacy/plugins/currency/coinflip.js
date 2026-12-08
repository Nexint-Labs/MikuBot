const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { balanceCheck, expGain, transferAmount, settleGame } = require('../../functions/currency.js');
const { embed } = require('../../functions/embed.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { devMode, devMsg, typeEmoji } = require('../../config.js');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

module.exports = {
	cooldown: 5,
	data: new SlashCommandBuilder()
		.setName('coinflip')
		.setDescription('Coinflip coins (with REALLY terrible odds).')
		.addStringOption(option =>
			option
				.setName('side')
				.setDescription('Heads or tails?')
				.setRequired(true)
				.addChoices(
					{ name: 'Heads', value: 'heads' },
					{ name: 'Tails', value: 'tails' },
				))
		.addIntegerOption(option =>
			option
				.setName('coins')
				.setDescription('The coin amount.'))
		.addIntegerOption(option =>
			option
				.setName('zeros')
				.setDescription('The amount of zeroes behind.'))
		.addStringOption(option =>
			option
				.setName('all')
				.setDescription('Coinflip all coins?')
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

		// coinflip opt out check
		let value = await optOutIntChk(guildMember);
		if (value == -1) {
			let userEmbed = await embed("Coinflip", "You are opted out. Balance commands will not work.", null, null);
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

		// checks and rng value
		let rng = Math.random();
		if (addedCoins <= 0) {
			let userEmbed = await embed("Coinflip", "Coin value must be positive.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}
		if (addedCoins > balanceUser.value) {
			let userEmbed = await embed("Coinflip", "You have insufficient funds to perform this action.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// shortened?
		let shortened = true;

		const stake = addedCoins;
		// coinflip logic
		let coinToss = interaction.options.getString("side");
		if (rng < 0.5) {
			switch (interaction.options.getString("side")) {
				case "heads":
					coinToss = "tails";
					break;
				default:
					coinToss = "heads";
			}
			addedCoins = addedCoins * -1
		}
		const settlement = await settleGame(guildMember, stake, addedCoins);
        if (settlement.error) {
            await interaction.editReply({ embeds: [await embed("Coinflip", settlement.error, null, null)] });
            return;
        }
        balanceUser = settlement.account;

		// artificial delay to make it look interesting
		let userEmbed = await embed("Coinflip", `Coinflipping ${(await abbrevBalance(Math.abs(addedCoins))).displayValue} coins [${typeEmoji}]`, null, null);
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
				msg = `You decided to coinflip ${addedCoins.displayValue} coins and landed ${coinToss}, making your coins back.\nYour updated balance: ${newCoinAmt.displayValue} coins.`
				if (addedCoins.value < 0) {
					msg = `You decided to coinflip ${(await abbrevBalance(addedCoins.value * -1)).displayValue} coins and landed ${coinToss}, losing all of your coins.\nYour updated balance: ${newCoinAmt.displayValue} coins.`
				}
			} else {
				msg = `You decided to coinflip ${addedCoins.value} coins and landed ${coinToss}, making your coins back.\nYour updated balance: ${newCoinAmt.value} coins.`
				if (addedCoins.value < 0) {
					msg = `You decided to coinflip ${Math.abs(addedCoins.value)} coins and landed ${coinToss}, losing all of your coins.\nYour updated balance: ${newCoinAmt.value} coins.`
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
			return await embed("Coinflip", msg, null, null);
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