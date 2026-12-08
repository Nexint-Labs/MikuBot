const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { balanceCheck, workCheck, expGain, updateMulti } = require('../../functions/currency.js');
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
		let balanceUser = await balanceCheck(guildMember);
		let workUser = await workCheck(guildMember);
		balanceUser.multiplier = await updateMulti(guildMember);

		// check if a person has a job
		if (!jobs[workUser.jobId]) {
			let userEmbed = await embed("Work", "You do not have a job. Please apply for one with /apply!", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// automatically fire someone if it's been too long
		if (Math.floor(Date.now() / 1000) - Number(workUser.lastWorked) >= jobs[workUser.jobId].maxDays * 24 * 60 * 60) {
			workUser.jobId = -1;
			workUser.lastWorked = 0;
			workUser.wage = 0;
			await workUser.save();
			let userEmbed = await embed("Work", "You have been fired. Please apply for a new job with /apply!", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			let result = await dmNotify(guildMember, `You have now been fired in the channel ${response.resource.message.url}!`, null, null);
			if (result !== 0 && result.rawError.message != "Cannot send messages to this user") {
				throw result;
			}
			return;
		}

		let rng = Math.random(); // self explanatory code
		workUser.workCount += 1;
		let addedCoins = workUser.wage * (0.8 + (rng * 0.4));

		// check if promotion is necessary
		if (workUser.workCount % jobs[workUser.jobId].promo == 0) {
			workUser.wage += Math.round(jobs[workUser.jobId].promoAmount * (0.9 + (rng / 5)));
		}
		if (devMode) {
			addedCoins *= devMultiplier // conversion factor (how much more money it makes)
		} else {
			addedCoins *= prodMultiplier // conversion factor (how much more money it makes) - production setting
		}
		if (balanceUser.multiplier !== null) {
			addedCoins *= balanceUser.multiplier
		} else {
			balanceUser.multiplier = 1;
		}

		// Update values
		workUser.lastWorked = Math.floor(Date.now() / 1000);
		addedCoins = Math.max(-balanceUser.value, Math.round(addedCoins));
		balanceUser.value += addedCoins;
		let level = await expGain(guildMember);

		// Save values
		await balanceUser.save();
		await workUser.save();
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
				if (workUser.workCount % jobs[workUser.jobId].promo == 0) {
					msg += `\n-# You got a raise from working so hard! Your salary has increased by ${(await abbrevBalance(Math.round(jobs[workUser.jobId].promoAmount * (0.9 + (rng / 5))))).displayValue} coins.`
				}
			} else {
				msg = `You decided to work at your job and got ${addedCoins.value} coins.\nYour updated balance: ${newCoinAmt.value} coins.`;
				if (workUser.workCount % jobs[workUser.jobId].promo == 0) {
					msg += `\n-# You got a raise from working so hard! Your salary has increased by ${(await abbrevBalance(Math.round(jobs[workUser.jobId].promoAmount * (0.9 + (rng / 5))))).value} coins.`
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

		if (workUser.workCount % jobs[workUser.jobId].promo == 0) {
			await dmNotify(guildMember, `You have been promoted at your job in the channel ${response.resource.message.url}!\nNew Salary: ${(await abbrevBalance(workUser.wage)).displayValue} coins.`, null, null);
		}

		await balRefresh();
		return;
	},
};