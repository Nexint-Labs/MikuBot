const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { balanceCheck, expGain, transferAmount, settleGame } = require('../../functions/currency.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { embed } = require('../../functions/embed.js');
const { devMode, devMsg, devID } = require('../../config.js');

module.exports = {
	cooldown: 5,
	data: new SlashCommandBuilder()
		.setName('blackjack')
		.setDescription('Play blackjack. WIP.')
		.addIntegerOption(option =>
			option
				.setName('coins')
				.setDescription('The coin amount to bet.'))
		.addIntegerOption(option =>
			option
				.setName('zeros')
				.setDescription('The amount of zeroes behind.'))
		.addStringOption(option =>
			option
				.setName('all')
				.setDescription('Bet all coins?')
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

		// setup some variables
		let guildMember = interaction.user;
		let shortened = true;

		// opt out check
		let value = await optOutIntChk(guildMember);
		if (value == -1) {
			let userEmbed = await embed("Blackjack", "You are opted out. Balance commands will not work.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// balance check
		let balanceUser = await balanceCheck(guildMember);
		let transfer = transferAmount(
            interaction.options.getInteger("coins"),
            interaction.options.getInteger("zeros"),
            interaction.options.getString("all") === "true",
            balanceUser.value
        );
        if (!Number.isFinite(transfer)) {
            transfer = 0;
        }
		if (transfer > balanceUser.value) {
			let userEmbed = await embed("Blackjack", "You have insufficient funds to perform this action.", null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// check if trying to use less than 0 coins
		if (transfer <= 0) {
			let userEmbed = await embed("Blackjack", `Please input a positive amount of money.`, null, null);
			await interaction.editReply({
				embeds: [userEmbed]
			});
			return;
		}

		// pre-emptive transfer
		const settlement = await settleGame(guildMember, transfer, -transfer);
        if (settlement.error) {
            await interaction.editReply({ embeds: [await embed("Blackjack", settlement.error, null, null)] });
            return;
        }
        balanceUser = settlement.account;

		// get card
		let deck = [];
		for (let i = 0; i < 13; i++) {
			for (let j = 0; j < 4; j++) {
				deck.push(i + 1);
			}
		}

		// define decks
		let dealerCards = [];
		let playerCards = [];

		// pick card function
		const pickCard = async function (cardDeck) {
			let cardPicked = Math.floor(Math.random() * deck.length);
			cardDeck.push(deck[cardPicked]);
			deck.splice(cardPicked, 1);
			return;
		}

		// calculate card function
		const calculateCard = async function (cardDeck) {
			let cardTotal = 0;
			let cards = [];
			let aceCount = 0;
			for (let i = 0; i < cardDeck.length; i++) {
				let card = cardDeck[i];
				if (card > 10) {
					cardTotal += 10;
					switch (card) {
						case 11:
							cards.push("J");
							break;
						case 12:
							cards.push("Q");
							break;
						case 13:
							cards.push("K");
							break;
						default:
							// this piece of code shouldnt run.
							// if this error happens, good luck. I wish you best of luck when debugging.
							throw new Error("Whoops!\nSomething seriously went wrong, and I can't pinpoint where it went.\nGood luck, have fun.\n\n- Nexint");
					}
				} else if (card < 2) {
					cardTotal += 11;
					aceCount += 1;
					cards.push("A");
				} else {
					cardTotal += card;
					cards.push(`${card}`);
				}
				if (cardTotal > 21 && aceCount > 0) {
					cardTotal -= 10;
					aceCount -= 1;
				}
			}
			// build return values
			let returnValue = {
				cards: cards,
				cardTotal: cardTotal
			}
			return returnValue;
		}

		// pick 2 cards for the dealer
		// note that a for loop is less efficient than just doing this twice, considering how blackjack works
		pickCard(dealerCards);
		pickCard(dealerCards);

		// calculate cards
		let player = await calculateCard(playerCards);
		let dealer = await calculateCard(dealerCards);

		// lost or not
		let lost = null;
		let transferred = false;
		let newCoinAmt;

		// hit till 17 or 5 cards exceeded
		while (dealer.cardTotal < 17 && dealer.cards.length < 5) {
			pickCard(dealerCards);
			dealer = await calculateCard(dealerCards);
		}

		// pick 2 cards for the player
		pickCard(playerCards);
		pickCard(playerCards);

		// build message
		const embedBuild = async function (stand) {

			// calculate cards again
			player = await calculateCard(playerCards);
			dealer = await calculateCard(dealerCards);

			// Prepare message
			let msg = "";
			let playercards = player.cards[0];
			for (let i = 1; i < player.cards.length; i++) {
				playercards += ", "
				playercards += player.cards[i];
			}
			let dealercards = dealer.cards[0];
			for (let i = 1; i < dealer.cards.length; i++) {
				dealercards += ", "
				dealercards += dealer.cards[i];
			}

			// set lost value
			if (player.cards.length >= 5 && player.cardTotal <= 21) {
				lost = false;
			} else if (player.cardTotal > 21) {
				if (dealer.cardTotal > 21) {
					lost = "tie";
				} else {
					lost = true;
				}
			} else if (player.cardTotal == 21) {
				if (dealer.cardTotal == 21) {
					lost = "tie";
				} else {
					lost = false;
				}
			} else if (stand) {
				if (dealer.cardTotal > 21) {
					lost = false;
				} else if (dealer.cardTotal > player.cardTotal) {
					lost = true;
				} else if (dealer.cardTotal == player.cardTotal) {
					lost = "tie";
				} else {
					lost = false;
				}
			}

			// define values for the text
			let level = 0;

			// set balance
			if (transferred == false) {
				if (lost === true) {
					newCoinAmt = await abbrevBalance(balanceUser.value);
					level = await expGain(guildMember);
					transferred = true;
				} else if (lost === false) {
					const payout = await settleGame(guildMember, 0, transfer * 2);
                    if (payout.error) {
                        throw new Error(payout.error);
                    }
                    balanceUser = payout.account;
					newCoinAmt = await abbrevBalance(balanceUser.value);
					level = await expGain(guildMember);
					transferred = true;
				} else if (lost === "tie") {
					const payout = await settleGame(guildMember, 0, transfer);
                    if (payout.error) {
                        throw new Error(payout.error);
                    }
                    balanceUser = payout.account;
					transferred = true;
					newCoinAmt = await abbrevBalance(balanceUser.value);
					level = await expGain(guildMember);
				}
			}

			// display the output text
			if (lost === true) {

				// lose text
				if (shortened) {
					msg = `You have lost ${(await abbrevBalance(transfer)).displayValue} coins.\n\nDealer: ${dealercards} (${dealer.cardTotal})\nPlayer: ${playercards} (${player.cardTotal})\n\nNew balance: ${newCoinAmt.displayValue}`;
				} else {
					msg = `You have lost ${transfer} coins.\n\nDealer: ${dealercards} (${dealer.cardTotal})\nPlayer: ${playercards} (${player.cardTotal})\n\nNew bank balance: ${newCoinAmt.value}`;
				}
			} else if (lost === false) {

				// win text
				if (shortened) {
					msg = `You have won ${(await abbrevBalance(transfer)).displayValue} coins.\n\nDealer: ${dealercards} (${dealer.cardTotal})\nPlayer: ${playercards} (${player.cardTotal})\n\nNew balance: ${newCoinAmt.displayValue}`;
				} else {
					msg = `You have won ${transfer} coins.\n\nDealer: ${dealercards} (${dealer.cardTotal})\nPlayer: ${playercards} (${player.cardTotal})\n\nNew bank balance: ${newCoinAmt.value}`;
				}
			} else if (lost === "tie") {

				// tied text
				if (shortened) {
					msg = `You have tied against the bot, and have not gained or lost anything.\n\nDealer: ${dealercards} (${dealer.cardTotal})\nPlayer: ${playercards} (${player.cardTotal})\n\nNew balance: ${newCoinAmt.displayValue}`;
				} else {
					msg = `You have tied against the bot, and have not gained or lost anything.\n\nDealer: ${dealercards} (${dealer.cardTotal})\nPlayer: ${playercards} (${player.cardTotal})\n\nNew balance: ${newCoinAmt.value}`;
				}
			} else {
				if (shortened) {
					msg = `You have bet ${(await abbrevBalance(transfer)).displayValue} coins.\n\nDealer: ${dealer.cards[0]}, ???\nPlayer: ${playercards} (${player.cardTotal})`;
				} else {
					msg = `You have bet ${transfer} coins.\n\nDealer: ${dealer.cards[0]}, ???\nPlayer: ${playercards} (${player.cardTotal})`;
				}
			}

			// misc level text
			if (level > 0) {
				msg += `\n\nYou gained an additional level! Your level is now ${level}`;
			}
			if (devMode) {
				msg += "\n-# " + devMsg;
			}
			msg += "\n\n-# Legal disclaimer: **I do not endorse underage gambling. Use this command responsibly.**";

			// return embed
			return await embed("Blackjack", msg, null, null);
		}

		// row builder
		const rowBuild = async function () {

			// shortened numbers text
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

			// hit / stand text
			if (lost === null) {
				rows.addComponents(
					new ButtonBuilder()
						.setCustomId("hit")
						.setLabel('Hit')
						.setStyle(ButtonStyle.Primary)
				);
				rows.addComponents(
					new ButtonBuilder()
						.setCustomId("stand")
						.setLabel('Stand')
						.setStyle(ButtonStyle.Primary)
				);

			}
			return rows;
		}

		// define userembed and row
		let userEmbed = await embedBuild(false);
		let row = await rowBuild();

		// analytics
		addCommandsUsed(interaction.user);

		// send reply
		await interaction.editReply({
			embeds: [userEmbed],
			components: [row],
		});

		// balance refresh function
		const blackjackRefresh = async function () {
			const collectorFilter = i => i.user.id === interaction.user.id;
			try {
				const confirmation = await response.resource.message.awaitMessageComponent({ filter: collectorFilter, time: 120_000 });

				// Toggle short
				if (confirmation.customId == "short") {
					shortened = !shortened;
					userEmbed = await embedBuild(false);
					row = await rowBuild();
					await confirmation.update({
						embeds: [userEmbed],
						components: [row],
						withResponse: true,
						withReply: true
					})
					await blackjackRefresh();
					return;
				}

				// hit
				if (confirmation.customId == "hit") {
					pickCard(playerCards);
					userEmbed = await embedBuild(false);
					row = await rowBuild();
					await confirmation.update({
						embeds: [userEmbed],
						components: [row],
						withResponse: true,
						withReply: true
					})
					await blackjackRefresh();
					return;
				}

				// stand
				if (confirmation.customId == "stand") {
					userEmbed = await embedBuild(true);
					row = await rowBuild();
					await confirmation.update({
						embeds: [userEmbed],
						components: [row],
						withResponse: true,
						withReply: true
					})
					await blackjackRefresh();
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
				} else {
					throw error;
				}
			}
		}

		// start refreshing
		await blackjackRefresh();

		return;
	},
};