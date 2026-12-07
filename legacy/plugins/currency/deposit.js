const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { balanceCheck, bankCheck } = require('../../functions/currency.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { embed } = require('../../functions/embed.js');
const { devMode, devMsg } = require('../../config.js');

module.exports = {
	cooldown: 5,
	data: new SlashCommandBuilder()
		.setName('deposit')
		.setDescription('Deposit a specific amount into the bank.')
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
		let value = await optOutIntChk(interaction.user);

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
		if (value == -1) {
			let userEmbed = await embed("Deposit", "You are opted out. Balance commands will not work.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// get the balance and bank values
		let userBalance = await balanceCheck(interaction.user);
		let bankBalance = await bankCheck(interaction.user);
		let transfer;
		if (interaction.options.getInteger("zeros") === null) {
			transfer = interaction.options.getInteger("coins");
		} else {
			transfer = interaction.options.getInteger("coins") * Math.pow(10, interaction.options.getInteger("zeros"));
		}
		if (interaction.options.getString("all") === "true") {
			transfer = userBalance.value;
		}
		if (transfer === null || isNaN(transfer)) {
			transfer = 0;
		}

		// check if coins is enough
		if (transfer > userBalance.value) {
			let userEmbed = await embed("Deposit", "You have insufficient funds to perform this action.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// make sure coins dont overflow
		if (transfer > bankBalance.maxValue - bankBalance.value) {
			transfer = bankBalance.maxValue - bankBalance.value;
		}

		// check if trying to deposit less than 0 coins
		if (transfer < 0) {
			let userEmbed = await embed("Deposit", "You can't deposit less than 0 coins.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// perform action and save
		userBalance.value -= transfer;
		bankBalance.value += transfer;
		await userBalance.save();
		await bankBalance.save();
		transfer = await abbrevBalance(transfer);

		// shortened?
		let shortened = true;

		// build message
		const embedBuild = async function () {

			// Prepare message
			let msg = "";
			if (shortened) {
				msg = `Deposited ${transfer.displayValue} coins into the bank.\nNew balance: ${(await abbrevBalance(userBalance.value)).displayValue} coins.\nNew bank balance: ${(await abbrevBalance(bankBalance.value)).displayValue} coins.`;
			} else {
				msg = `Deposited ${transfer.value} coins into the bank.\nNew balance: ${(await abbrevBalance(userBalance.value)).value} coins.\nNew bank balance: ${(await abbrevBalance(bankBalance.value)).value} coins.`;
			}
			if (devMode) {
				msg += "\n-# " + devMsg;
			}

			// return embed
			return await embed("Deposit", msg, null, null);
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