const { SlashCommandBuilder, MessageFlags, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { queryItem, convItem, convNameToID } = require('../../functions/currency.js');
const { embed, embedPlusDesc } = require('../../functions/embed.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { getUser } = require('../../functions/shardInfo.js');
const { useItem } = require('../../functions/useItem.js');
const { devMode, devMsg } = require('../../config.js');

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('inv')
        .setDescription('View anyone\'s inventory!')
        .addUserOption(option =>
            option
                .setName('user')
                .setDescription('The person\'s inventory to check. Defaults to yourself.'))
        .addStringOption(option =>
            option
                .setName('name')
                .setDescription('The person\'s inventory to check by name. Overridden by user.'))
        .addStringOption(option =>
            option
                .setName('id')
                .setDescription('The person\'s inventory to check. Overridden by user.'))
        .addIntegerOption(option =>
            option
                .setName('qty')
                .setDescription('The quantity of item to use.')),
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

        // Get current user
        let guildMember = interaction.options.getUser("user");
        if (guildMember === null) {
            let userID = interaction.options.getString("id");
            if (interaction.options.getString("name") !== null && userID === null) {
                userID = await convNameToID(interaction.options.getString("name"));
            }
            if (userID !== null) {
                guildMember = await getUser(userID);
            } else if (interaction.options.getString("name") === null) {
                guildMember = interaction.user;
            }
            if (guildMember === null) {
                let msg = await embed("Inventory", "This user does not exist.", null, null);
                await interaction.editReply({
                    embeds: [msg],
                    flags: MessageFlags.Ephemeral
                });
                return
            }
        }

        // opt out check
        let value = await optOutIntChk(guildMember);
        if (value == -1) {
            let userEmbed = await embed("Inventory", "This person is opted out. Balance commands will not work.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        // Pull the items
        let itemList = await queryItem(undefined, guildMember);
        let itemListLength = 1;
        let qty = interaction.options.getInteger("qty");
        if (qty === null) {
            qty = 1;
        }

        let page = 1; // item page count
        let maxPage = Math.max(1, Math.ceil(itemList.length / itemListLength));

        // shortened?
        let shortened = interaction.options.getBoolean("short");
        if (shortened === null) {
            shortened = true;
        }

        const store = async function () {

            // special case if you have no items
            if (itemList.length == 0) {
                let msg = `${guildMember.displayName} has no items in their inventory.`
                if (guildMember.displayName == undefined) {
                    msg = `${guildMember.globalName} has no items in their inventory.`;
                }
                if (guildMember.id == interaction.user.id) {
                    msg = `You have no items in your inventory.`;
                }
                return await embed("Inventory", msg, null, null);
            }

            // Build inventory
            let msg = "";
            let titleDescArray = [];
            for (let i = 0; i < itemListLength; i++) {
                if (itemList[i + (page - 1) * itemListLength] != undefined) {
                    let item = await convItem(itemList[i + (page - 1) * itemListLength].name);
                    if (item != undefined) {
                        msg = ""
                        titleDescArray.push(`\n\nItem ${i + 1 + (page - 1) * itemListLength}: ${item.name}`);
                        msg += `\nDescription: ${item.desc}`;
                        if (shortened) {
                            msg += `\nQuantity: ${(await abbrevBalance(itemList[i + (page - 1) * itemListLength].value)).displayValue}`;
                            if (item.value > 0) {
                                msg += `\nValue: ${(await abbrevBalance((item.value) * (itemList[i + (page - 1) * itemListLength].value))).displayValue} (${(await abbrevBalance(item.value)).displayValue} x ${(await abbrevBalance(itemList[i + (page - 1) * itemListLength].value)).displayValue})`;
                            } else {
                                msg += `\nThis item has no set value!`
                            }
                        } else {
                            msg += `\nQuantity: ${(await abbrevBalance(itemList[i + (page - 1) * itemListLength].value)).value}`;
                            if (item.value > 0) {
                                msg += `\nValue: ${(await abbrevBalance((item.value) * (itemList[i + (page - 1) * itemListLength].value))).value} (${(await abbrevBalance(item.value)).value} x ${(await abbrevBalance(itemList[i + (page - 1) * itemListLength].value)).value})`;
                            } else {
                                msg += `\nThis item has no set value!`
                            }
                        }

                        msg += `\n-# ID: ${itemList[i + (page - 1) * itemListLength].name}`;
                        titleDescArray.push(msg);
                    }
                }
            }
            msg = `${guildMember.displayName}'s inventory:`;
            if (guildMember.displayName == undefined) {
                msg = `${guildMember.globalName}'s inventory:`;
            }
            if (guildMember.id == interaction.user.id) {
                msg = `Your inventory:`;
            }
            if (devMode) {
                msg += "\n-# " + devMsg;
            }
            let embedBuild = await embedPlusDesc("Inventory", msg, null, null, titleDescArray[0], titleDescArray[1], titleDescArray[2], titleDescArray[3], titleDescArray[4], titleDescArray[5]);
            return embedBuild;
        }

        let userEmbed = await store();
        let selectedItem;

        // Action row for items
        const row = new ActionRowBuilder();
        row.addComponents(
            new ButtonBuilder()
                .setCustomId("back")
                .setLabel('<--')
                .setStyle(ButtonStyle.Secondary)
        );
        row.addComponents(
            new ButtonBuilder()
                .setCustomId("prev")
                .setLabel('<')
                .setStyle(ButtonStyle.Primary)
        );
        row.addComponents(
            new ButtonBuilder()
                .setCustomId("next")
                .setLabel('>')
                .setStyle(ButtonStyle.Primary)
        );
        row.addComponents(
            new ButtonBuilder()
                .setCustomId("max")
                .setLabel('-->')
                .setStyle(ButtonStyle.Secondary)
        );
        if (guildMember.id == interaction.user.id) {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId("use")
                    .setLabel('Use')
                    .setStyle(ButtonStyle.Success)
            );
        }

        // Second row for confirm / back
        const rowBuild2 = async function (cont) {
            let row = new ActionRowBuilder();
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

        // Send the reply
        await interaction.editReply({
            embeds: [userEmbed],
            components: [row],
        });

        let row2 = rowBuild2();

        // Shop function
        const shop = async function () {
            const collectorFilter = i => i.user.id === interaction.user.id;
            try {
                const confirmation = await response.resource.message.awaitMessageComponent({ filter: collectorFilter, time: 120_000 });

                if (confirmation.customId == "back") {
                    page = 1;
                }
                if (confirmation.customId == "prev") {
                    page -= 1;
                    if (page < 1) {
                        page = maxPage;
                    }
                }
                if (confirmation.customId == "next") {
                    page += 1;
                    if (page > maxPage) {
                        page = 1;
                    }
                }
                if (confirmation.customId == "max") {
                    page = maxPage
                }

                if (confirmation.customId == "use") {
                    if (itemList[page - 1] && qty > 0 && itemList[page - 1].value >= qty) {
                        let item = await convItem(itemList[page - 1].name);
                        if (item.effects.consumable) {
                            userEmbed = await embed("Inventory", "Are you sure you want to use / eat this item?", null, null);
                            row2 = await rowBuild2(true);
                            await confirmation.update({
                                embeds: [userEmbed],
                                components: [row2],
                            });
                            await shop();
                            return;
                        } else {
                            userEmbed = await embed("Inventory", "This item is non consumable.", null, null);
                            row2 = await rowBuild2(false);
                            await confirmation.update({
                                embeds: [userEmbed],
                                components: [row2],
                            });
                            await shop();
                            return;
                        }
                    } else {
                        userEmbed = await embed("Inventory", "You do not have any of this item to use.", null, null);
                        row2 = await rowBuild2(false);
                        await confirmation.update({
                            embeds: [userEmbed],
                            components: [row2],
                        });
                        await shop();
                        return;
                    }
                }
                if (confirmation.customId == "cont") {
                    itemList = itemList[page - 1];
                    await useItem(itemList, interaction, qty, confirmation, guildMember, response);
                    return;
                }
                userEmbed = await store();
                await confirmation.update({
                    embeds: [userEmbed],
                    components: [row],
                });
                await shop();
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

        await shop();
        return;

        // Check for button input

    },
};