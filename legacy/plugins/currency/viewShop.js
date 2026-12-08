const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { buyItem, balanceCheck } = require('../../functions/currency.js');
const { embed, embedPlusDesc } = require('../../functions/embed.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { items } = require('./config.js')
const { devMode, devMsg } = require('../../config.js');

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('shop')
        .setDescription('View the items on the shop! (Version 2)')
        .addIntegerOption(option =>
            option
                .setName('qty')
                .setDescription('The quantity of item to shop for.')),
    async execute(interaction) {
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
        let guildMember = interaction.user;
        let value = await optOutIntChk(guildMember);
        if (value == -1) {
            let userEmbed = await embed("Shop", "This person is opted out. Balance commands will not work.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        // Pull the items
        let itemList = [];
        let itemListLength = 2;
        for (let i = 0; i < items.length; i++) {
            if (items[i].available == true) {
                itemList.push(items[i]);
            }
        }
        let qty = interaction.options.getInteger("qty");
        if (qty === null) {
            qty = 1;
        }
        if (qty < 1) {
            let userEmbed = await embed("Shop", "You must input a positive number for the quantity.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        let page = 1; // store page count
        let maxPage = Math.ceil(itemList.length / itemListLength);

        // shortened values?
        let shortened = true;

        // Action row for items
        const rowBuild = async function () {

            // Build storefront
            let count = 0;
            let rows = new ActionRowBuilder();
            for (let i = 0; i < itemListLength; i++) {
                if (itemList[i + (page - 1) * itemListLength] != undefined) {
                    count += 1;
                }
            }
            rows.addComponents(
                new ButtonBuilder()
                    .setCustomId("back")
                    .setLabel('<')
                    .setStyle(ButtonStyle.Secondary)
            );
            for (let i = 0; i < count; i++) {
                rows.addComponents(
                    new ButtonBuilder()
                        .setCustomId(i.toString())
                        .setLabel((i + 1).toString())
                        .setStyle(ButtonStyle.Primary)
                );
            }
            rows.addComponents(
                new ButtonBuilder()
                    .setCustomId("next")
                    .setLabel('>')
                    .setStyle(ButtonStyle.Secondary)
            );

            // Shortened row actionbar?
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
        const rowBuild2 = async function (cont) {
            row = new ActionRowBuilder();
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId("back2")
                    .setLabel('Back')
                    .setStyle(ButtonStyle.Danger)
            );
            if (cont) {
                row.addComponents(
                    new ButtonBuilder()
                        .setCustomId("cont")
                        .setLabel('Continue')
                        .setStyle(ButtonStyle.Success)
                );
            }
            return row;
        }
        let row = await rowBuild();

        const store = async function () {
            // Build storefront
            let msg = "";
            let count = 0;
            let titleDescArray = [];
            for (let i = 0; i < itemListLength; i++) {
                if (itemList[i + (page - 1) * itemListLength] != undefined) {
                    msg = "";

                    // title
                    titleDescArray.push(`\n\nItem ${i + 1}: ${itemList[i + (page - 1) * itemListLength].name}`);

                    // desc
                    msg += `\nDescription: ${itemList[i + (page - 1) * itemListLength].desc}`
                    if (shortened) {
                        msg += `\nPrice: ${(await abbrevBalance(itemList[i + (page - 1) * itemListLength].value * qty)).displayValue} (${(await abbrevBalance(itemList[i + (page - 1) * itemListLength].value)).displayValue} x ${(await abbrevBalance(qty)).displayValue})`;
                    } else {
                        msg += `\nPrice: ${(await abbrevBalance(itemList[i + (page - 1) * itemListLength].value * qty)).value} (${(await abbrevBalance(itemList[i + (page - 1) * itemListLength].value)).value} x ${(await abbrevBalance(qty)).value})`;
                    }
                    msg += `\n-# ID: ${itemList[i + (page - 1) * itemListLength].id}`;
                    titleDescArray.push(msg);
                    count += 1;
                }
            }
            msg = "Buy something from the shop!"
            msg += "\n-# Page #" + page + " / " + maxPage;
            if (devMode) {
                msg += "\n-# " + devMsg;
            }
            let embedBuild = await embedPlusDesc("Shop", msg, null, null, titleDescArray[0], titleDescArray[1], titleDescArray[2], titleDescArray[3], titleDescArray[4], titleDescArray[5]);
            return embedBuild;
        }

        let userEmbed = await store();

        // Helper function


        // Send the reply
        await interaction.editReply({
            embeds: [userEmbed],
            components: [row],
        });

        // Shop function
        const shop = async function (item) {
            let selectedItem = item;
            const collectorFilter = i => i.user.id === interaction.user.id;
            try {
                const confirmation = await response.resource.message.awaitMessageComponent({ filter: collectorFilter, time: 120_000 });

                // Back / next page
                if (confirmation.customId == "back") {
                    page -= 1;
                    if (page < 1) {
                        page = maxPage;
                    }
                    row = await rowBuild();
                    userEmbed = await store();
                    await confirmation.update({
                        embeds: [userEmbed],
                        components: [row],
                    })
                    await shop();
                    return;
                }
                if (confirmation.customId == "next") {
                    page += 1;
                    if (page > maxPage) {
                        page = 1;
                    }
                    row = await rowBuild();
                    userEmbed = await store();
                    await confirmation.update({
                        embeds: [userEmbed],
                        components: [row],
                        withResponse: true,
                        withReply: true
                    })
                    await shop();
                    return;
                }

                // go back
                if (confirmation.customId == "back2") {
                    row = await rowBuild();
                    userEmbed = await store();
                    await confirmation.update({
                        embeds: [userEmbed],
                        components: [row],
                    })
                    await shop();
                    return;
                }

                // short?
                if (confirmation.customId == "short") {
					shortened = !shortened;
					row = await rowBuild();
					userEmbed = await store();
					await confirmation.update({
						embeds: [userEmbed],
						components: [row],
					})
					await shop();
					return;
				}

                // Get the right item
                if (selectedItem === undefined) {
                    selectedItem = Number(confirmation.customId) + ((page - 1) * itemListLength);
                }

                // Make sure the item actually exists.
                if (itemList[selectedItem] === undefined) {
                    // Send message
                    row = await rowBuild2(false);
                    userEmbed = await embed("Shop", "This item doesn't exist.", null, null);
                    await confirmation.update({
                        embeds: [userEmbed],
                        components: [row],
                    })
                    await shop();
                    return;
                }

                // Confirm or deny?
                if (confirmation.customId != "cont") {
                    let balanceUser = await balanceCheck(guildMember);

                    // If we don't have enough money, we send an error message.
                    if (balanceUser.value < itemList[selectedItem].value * qty) {
                        row = await rowBuild2(false);
                        userEmbed = await embed("Shop", "You do not have enough money.", null, null);
                        await confirmation.update({
                            embeds: [userEmbed],
                            components: [row],
                        })
                        await shop();
                        return;
                    }

                    // Confirmation prompt.
                    if (shortened) {
                        msg = `Are you sure you want to purchase ${(await abbrevBalance(qty)).displayValue} ${itemList[selectedItem].name}(s)?\n-# This purchase is worth ${(await abbrevBalance(itemList[selectedItem].value * qty)).displayValue} coins.`;
                    } else {
                        msg = `Are you sure you want to purchase ${(await abbrevBalance(qty)).value} ${itemList[selectedItem].name}(s)?\n-# This purchase is worth ${(await abbrevBalance(itemList[selectedItem].value * qty)).value} coins.`;
                    }
                    userEmbed = await embed("Shop", msg, null, null);
                    row = await rowBuild2(true);
                    await confirmation.update({
                        embeds: [userEmbed],
                        components: [row],
                        withResponse: true,
                        withReply: true
                    })
                    await shop(selectedItem);
                    return;
                }

                // analytics
                addCommandsUsed(interaction.user);

                // buy item
                let bought = await buyItem(itemList[item].id, guildMember, qty);

                // Holdover from previous code. This should not be run, but a safeguard regardless.
                if (!bought) {
                    // Send message
                    await confirmation.update({
                        content: bought === false ? "You don't have enough money." : "Invalid item, quantity or purchase cost.",
                        embeds: [],
                        components: [],
                    })
                    return;
                }

                // Send message
                if (shortened) {
                    msg = `You have now bought ${(await abbrevBalance(qty)).displayValue} ${itemList[item].name}(s) (ID: ${bought.itemUser.name})!\n\nYou now have ${(await abbrevBalance(bought.itemUser.value)).displayValue} ${itemList[item].name}.\nYour updated balance is now ${(await abbrevBalance(bought.user.value)).displayValue}.`;
                } else {
                    msg = `You have now bought ${(await abbrevBalance(qty)).value} ${itemList[item].name}(s) (ID: ${bought.itemUser.name})!\n\nYou now have ${(await abbrevBalance(bought.itemUser.value)).value} ${itemList[item].name}.\nYour updated balance is now ${(await abbrevBalance(bought.user.value)).value}.`;
                }
                userEmbed = await embed("Shop", msg, null, null);
                await confirmation.update({
                    embeds: [userEmbed],
                    components: [],
                })
                return;
            } catch (error) {

                // Interaction Collector Errors
                if (error.name.toLowerCase().includes("[InteractionCollectorError]".toLowerCase())) {
                    userEmbed = await embed("Shop", "Confirmation not received within 2 minutes.", null, null);
                    await interaction.editReply({
                        embeds: [userEmbed],
                        components: [],
                    });
                } else if (error.name != "Unknown interaction") {
					console.log(error.name);
					throw error;
				}
            }
        }

        await shop();
        return;

        // Check for button input

    },
};