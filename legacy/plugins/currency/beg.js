const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { balanceCheck, expGain, updateMulti } = require('../../functions/currency.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { embed } = require('../../functions/embed.js');
const { devMode, devMsg, prodMultiplier, devMultiplier } = require('../../config.js');

module.exports = {
	cooldown: 30,
	data: new SlashCommandBuilder()
		.setName('beg')
		.setDescription('Beg to gain money for the balance system. Cooldown of 30 seconds.'),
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

		// setup some variables
		let guildMember = interaction.user;
		let shortened = true;

		// coinflip opt out check
		let value = await optOutIntChk(guildMember);
		if (value == -1) {
			let userEmbed = await embed("Beg", "You are opted out. Balance commands will not work.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// balance check
		let balanceUser = await balanceCheck(guildMember);
            balanceUser.multiplier = await updateMulti(guildMember);
		let rng = Math.random();
		let addedCoins;
		if (rng < 0.1) {
			addedCoins = 0;
		} else if (rng > 0.99) {
			addedCoins = 5000000 + Math.round(Math.random() * 10000000);
		} else {
			addedCoins = 500 + Math.round(Math.random() * 1000);
		}

		// multiplier (dev command)
		if (devMode) {
			addedCoins *= devMultiplier // conversion factor (how much more money it makes)
		} else {
			addedCoins *= prodMultiplier // conversion factor (how much more money it makes) - production setting
		}
		if (balanceUser.multiplier !== null) {
			addedCoins *= balanceUser.multiplier
		}
		balanceUser.value += addedCoins;

		// save
		await balanceUser.save();
		addedCoins = await abbrevBalance(addedCoins);
		let newCoinAmt = await abbrevBalance(balanceUser.value);
		let level = await expGain(guildMember);

		// build message
		const embedBuild = async function () {

			// Prepare message
			let msg = "";
			if (shortened) {
				msg = `You decided to beg and got ${addedCoins.displayValue} coins.\n\nYour updated balance: ${newCoinAmt.displayValue} coins.`;
				if (addedCoins.value == 0) {
					msg = `You decided to beg, but got ABSOLUTELY NOTHING BOZO.\n\nYour updated balance: ${newCoinAmt.displayValue} coins.`
				} else if (rng > 0.99) {
					msg = `You decided to beg and got a massive tip from a rich person, resulting in ${addedCoins.displayValue} coins.\n\nYour updated balance: ${newCoinAmt.displayValue} coins.`
				}
			} else {
				msg = `You decided to beg and got ${addedCoins.value} coins.\n\nYour updated balance: ${newCoinAmt.value} coins.`;
				if (addedCoins.value == 0) {
					msg = `You decided to beg, but got ABSOLUTELY NOTHING BOZO.\n\nYour updated balance: ${newCoinAmt.value} coins.`
				} else if (rng > 0.99) {
					msg = `You decided to beg and got a massive tip from a rich person, resulting in ${addedCoins.value} coins.\n\nYour updated balance: ${newCoinAmt.value} coins.`
				}
			}
			if (level > 0) {
				msg += `\n\nYou gained an additional level! Your level is now ${level}`;
			}
			if (devMode) {
				msg += "\n-# " + devMsg;
			}

			// return embed
			return await embed("Beg", msg, null, null);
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