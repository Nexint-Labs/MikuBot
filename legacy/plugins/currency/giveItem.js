const { SlashCommandBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { queryItem, convItem, queryItemName, transferItems } = require('../../functions/currency.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { dmNotify } = require('../../functions/notify.js');
const { embed } = require('../../functions/embed.js');
const { devMode, devMsg } = require('../../config.js');

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('give')
        .setDescription('Gives an item to someone! (WIP)')
        .addUserOption(option =>
            option
                .setName('user')
                .setRequired(true)
                .setDescription('The person\'s balance to send to.'))
        .addStringOption(option =>
            option
                .setName('name')
                .setRequired(true)
                .setDescription('The item name to give.'))
        .addIntegerOption(option =>
            option
                .setName('qty')
                .setRequired(true)
                .setDescription('The quantity of item to give.'))
        .addIntegerOption(option =>
            option
                .setName('id')
                .setDescription('The item ID to give. Overrides name.')),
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
            let userEmbed = await embed("Give", "This person is opted out. Balance commands will not work.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }
        value = await optOutIntChk(interaction.user);
        if (value == -1) {
            let userEmbed = await embed("Give", "You are opted out. Balance commands will not work", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        // check if payment is valid
        if (guildMember.id == interaction.user.id) {
            let userEmbed = await embed("Give", "You can't send items to yourself.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        // set variables up
        let id = interaction.options.getInteger("id");
        let itemList;
        if (id === null) {
            itemList = await queryItemName(interaction.options.getString("name"), interaction.user);
        } else {
            itemList = await queryItem(interaction.options.getInteger("id"), interaction.user);
        }
        let qty = interaction.options.getInteger("qty");
        if (qty === null) {
            qty = 1;
        }

        // Make sure user has enough of the item, and that item actually exists
        if (itemList === undefined) {
            let userEmbed = await embed("Give", "This item does not exist.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        // item quantity checks
        let item = await convItem(itemList.name);
        if (itemList.value < qty) {
            let userEmbed = await embed("Give", `You do not have enough ${item.name}(s).\nYou only have ${(await abbrevBalance(itemList.value)).displayValue} ${item.name}(s).`, null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }
        if (qty < 1) {
            let userEmbed = await embed("Give", `You must input a positive number for the quantity.`, null, null);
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
        let userEmbed = await embed("Give", `Are you sure you want to send ${guildMember.username} ${(await abbrevBalance(qty)).displayValue} ${item.name}(s)?\nYou have ${(await abbrevBalance(itemList.value)).displayValue} ${item.name}(s).`, null, null);
        await interaction.editReply({
            embeds: [userEmbed],
            components: [row],
        });

        // await user interaction
        const collectorFilter = i => i.user.id === interaction.user.id;
        try {
            const confirmation = await response.resource.message.awaitMessageComponent({ filter: collectorFilter, time: 30_000 });

            // Check if confirmed or not?
            if (confirmation.customId === 'confirm') {

                await confirmation.deferUpdate();
                const result = await transferItems(interaction.user, guildMember, item.id, qty);
                if (result.error) {
                    await confirmation.editReply({
                        embeds: [await embed("Give", result.error, null, null)],
                        components: []
                    });
                    return;
                }
                itemList = result.source;
                const itemReceive = result.destination;

                // Build message
                let msg = `Gave ${guildMember.username} ${(await abbrevBalance(qty)).displayValue} ${item.name}(s).\nYour new balance: ${(await abbrevBalance(itemList.value)).displayValue} ${item.name}(s).\nTheir new balance: ${(await abbrevBalance(itemReceive.value)).displayValue} ${item.name}(s).`;
                if (devMode) {
                    msg += "\n-# " + devMsg;
                }

                // Analytics
                addCommandsUsed(interaction.user);

                // Send message + dmNotify
                userEmbed = await embed("Give", msg, null, null);
                await confirmation.editReply({
                    embeds: [userEmbed],
                    components: [],
                    withResponse: true,
                });
                const notification = await dmNotify(guildMember, `${interaction.user.displayName} has sent you ${(await abbrevBalance(qty)).displayValue} ${item.name}(s) in the channel ${response.resource.message.url}!\nYour new balance: ${(await abbrevBalance(itemReceive.value)).displayValue} ${item.name}(s).`, null, null)
                if (notification !== 0 && notification?.code !== 50007) {
                    console.error("Item notification failed:", notification);
                }
            } else if (confirmation.customId === 'cancel') {

                // Cancel item payment
                userEmbed = await embed("Give", "Item payment cancelled.", null, null);
                await confirmation.update({
                    embeds: [userEmbed],
                    components: [],
                });
            }
        } catch (error) {

            // Interaction Collector Errors
            if (error.name.toLowerCase().includes("[InteractionCollectorError]".toLowerCase())) {

                // Cancel item payment when confirmation not received
                userEmbed = await embed("Give", "Confirmation not received within 30 seconds, cancelling.", null, null);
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