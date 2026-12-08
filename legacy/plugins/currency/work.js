const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { workForCoins, expGain } = require('../../functions/currency.js');
const { embed } = require('../../functions/embed.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { dmNotify } = require('../../functions/notify.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { jobs } = require('./config.js')
const { devMode, devMsg, prodMultiplier, devMultiplier, embedURL, embedIconURL, footerText, infoColor, devID } = require('../../config.js');

module.exports = {
	cooldown: 30,
	data: new SlashCommandBuilder()
		.setName('work')
		.setDescription('Work to gain money. Cooldown of 30 seconds.'),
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

		// check for opt out
		let guildMember = interaction.user;
		let value = await optOutIntChk(guildMember);
		if (value == -1) {
			let userEmbed = await embed("Work", "This person is opted out. Balance commands will not work.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// load balance numbers
		const result = await workForCoins(guildMember);
        if (result.error) {
            let message = "You do not have a job. Please apply for one with /apply!";
            if (result.error === "expired") {
                message = "You have been fired. Please apply for a new job with /apply!";
            }
            await interaction.editReply({ embeds: [await embed("Work", message, null, null)] });
            return;
        }
        const { balanceUser, workUser, raise } = result;
        let addedCoins = result.addedCoins;
        let level = await expGain(guildMember);

        addedCoins = await abbrevBalance(addedCoins);
		let newCoinAmt = await abbrevBalance(balanceUser.value);

		// shortened numbers or not
		let shortened = true;

		// build message
		const embedBuild = async function () {

			// Prepare message
			let msg;
			if (shortened) {
				msg = `You decided to work at your job and got ${addedCoins.displayValue} coins.\nYour updated balance: ${newCoinAmt.displayValue} coins.`;
				if (raise !== 0) {
					msg += `\n-# Your salary changed by ${(await abbrevBalance(raise)).displayValue} coins.`
				}
			} else {
				msg = `You decided to work at your job and got ${addedCoins.value} coins.\nYour updated balance: ${newCoinAmt.value} coins.`;
				if (raise !== 0) {
					msg += `\n-# Your salary changed by ${(await abbrevBalance(raise)).value} coins.`
				}
			}
			if (level > 0) {
				msg += `\n-# You gained an additional level! Your level is now ${level}`;
			}
			if (devMode) {
				msg += "\n-# " + devMsg;
			}

			// return embed
			return await embed("Work", msg, null, null);
		}

		// embed
		let userEmbed = await embedBuild();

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
                        } catch {}
					}
				} else if (error.name != "Unknown interaction") {
					console.log(error.name);
					throw error;
				}
			}
		}

		if (raise !== 0) {
			await dmNotify(guildMember, `You have been promoted at your job in the channel ${response.resource.message.url}!\nNew Salary: ${(await abbrevBalance(workUser.wage)).displayValue} coins.`, null, null);
		}

		await balRefresh();
		return;
	},
};