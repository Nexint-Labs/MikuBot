const { SlashCommandBuilder, MessageFlags, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { queryItem, convItem, queryItemName } = require('../../functions/currency.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { embed } = require('../../functions/embed.js');
const { useItem } = require('../../functions/useItem.js');

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('use')
        .setDescription('Use an item!')
        .addStringOption(option =>
            option
                .setName('name')
                .setRequired(true)
                .setDescription('The item name to use.'))
        .addIntegerOption(option =>
            option
                .setName('qty')
                .setDescription('The quantity of item to use.'))
        .addIntegerOption(option =>
            option
                .setName('id')
                .setDescription('The item ID to use. Overrides name.')),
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
            let userEmbed = await embed("Use Item", "This person is opted out. Balance commands will not work.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        // set variables up
        let id = interaction.options.getInteger("id");
        let itemList;
        if (id === null) {
            itemList = await queryItemName(interaction.options.getString("name"), guildMember);
        } else {
            itemList = await queryItem(interaction.options.getInteger("id"), guildMember);
        }
        let qty = interaction.options.getInteger("qty");
        if (qty === null) {
            qty = 1;
        }
        if (qty < 1) {
            let userEmbed = await embed("Use Item", `You must input a positive number for the quantity.`, null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return
        }

        // Make sure user has enough of the item, and that item actually exists
        if (itemList === undefined) {
            let userEmbed = await embed("Use Item", "This item does not exist.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }
        let item = await convItem(itemList.name);
        if (itemList.value < qty) {
            let userEmbed = await embed("Use Item", `You do not have enough ${item.name}(s).\nYou only have ${itemList.value} ${item.name}(s).`, null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        // Switch
        if (item.effects.consumable) {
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

            let userEmbed = await embed("Use Item", `Are you sure you want to use / eat ${(await abbrevBalance(qty)).displayValue} ${item.name}(s)?`, null, null);
            await interaction.editReply({
                embeds: [userEmbed],
                components: [row],
                withResponse: true,
            });

            const collectorFilter = i => i.user.id === interaction.user.id;
            try {
                const confirmation = await response.resource.message.awaitMessageComponent({ filter: collectorFilter, time: 30_000 });

                if (confirmation.customId === 'confirm') {

                    // useItem abstraction (since this code is duped)
                    await useItem(itemList, interaction, qty, confirmation, guildMember, response);
                    return;
                } else if (confirmation.customId === 'cancel') {
                    let userEmbed = await embed("Use Item", `Usage cancelled.`, null, null);
                    await confirmation.update({ embeds: [userEmbed], components: [] });
                }
            } catch (error) {
                if (error.name.toLowerCase().includes("[InteractionCollectorError]".toLowerCase())) {
                    let userEmbed = await embed("Use Item", `Confirmation not received within 30 seconds, cancelling.`, null, null);
                    await interaction.editReply({ embeds: [userEmbed], components: [] });
                } else {
                    throw error;
                }
            }
            return;
        }

        // Error message
        await interaction.editReply({
            content: "This item is non consumable.",
            flags: MessageFlags.Ephemeral
        });
        return;
    },
};