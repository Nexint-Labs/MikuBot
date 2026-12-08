const { SlashCommandBuilder, MessageFlags, ButtonBuilder, ButtonStyle, ActionRowBuilder } = require('discord.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { optOutCurrency } = require('../../functions/currency.js');
const { optOutAction } = require('../../functions/actionCmds.js');
const { optOutUsageData } = require('../../functions/usageData.js');
const { embed } = require('../../functions/embed.js');
const Sequelize = require('sequelize');

const sequelize = new Sequelize('database', 'user', 'password', {
    host: 'localhost',
    dialect: 'sqlite',
    logging: false,
    // SQLite only
    storage: 'database.sqlite',
});

const optOut = sequelize.define('optout', {
    author: {
        type: Sequelize.STRING,
        unique: true,
    }
});

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('data-opt-out')
        .setDescription('Opt out from data collection. Disables certain features and anonymizes all future data.'),
    async execute(interaction) {

        // defer replies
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
        const cleanup = async function () {
            await optOut.sync();
            await optOut.findOrCreate({ where: { author: interaction.user.id } });

            const actions = await optOutAction(interaction);
            const currency = await optOutCurrency(interaction);
            const usage = await optOutUsageData(interaction);
            await require("../../functions/marriage.js").deleteMarriageData(interaction.user.id);

            if (!actions || !currency || !usage) {
                return "You are opted out, but some stored data could not be removed. Run /data-opt-out again to retry.";
            }
            return "Opted out from data collection! - Note that your ID is still stored to opt you out.\n\n-# Certain services will not work for you. Moderation functions and notification settings in this bot still require your username and / or ID.";
        };

        if (value === -1) {
            const description = await cleanup();
            await interaction.editReply({ embeds: [await embed("Opt out", description, null, null)] });
            return;
        }

        // confirm / cancel row
        const confirm = new ButtonBuilder()
            .setCustomId('confirm')
            .setLabel('Confirm')
            .setStyle(ButtonStyle.Success);
        const cancel = new ButtonBuilder()
            .setCustomId('cancel')
            .setLabel('Cancel')
            .setStyle(ButtonStyle.Secondary);

        // actual action row
        const row = new ActionRowBuilder()
            .addComponents(cancel, confirm);
        let msg = await embed("Opt out", "Are you sure you want to opt out?\n\n-# This command resets your entire currency profile on all servers.", null, null);
        await interaction.editReply({
            embeds: [msg],
            components: [row],
            withResponse: true,
        });

        const collectorFilter = i => i.user.id === interaction.user.id;
        try {
            const confirmation = await response.resource.message.awaitMessageComponent({ filter: collectorFilter, time: 30_000 });

            if (confirmation.customId === 'confirm') {
                await confirmation.deferUpdate();
                const description = await cleanup();
                msg = await embed("Opt out", description, null, null);
                await confirmation.editReply({ embeds: [msg], components: [] });
            } else if (confirmation.customId === 'cancel') {

                msg = await embed("Opt out", "Opt-out cancelled.", null, null);
                await confirmation.update({
                    embeds: [msg],
                    components: [],
                    flags: MessageFlags.Ephemeral,
                    withResponse: true,
                });
            }
        } catch (error) {
            if (error.name.toLowerCase().includes("[InteractionCollectorError]".toLowerCase())) {
                await interaction.editReply({ content: 'Confirmation not received within 30 seconds, cancelling', components: [] });
            } else if (error.name != "Unknown interaction") {
                console.log(error.name);
                throw error;
            }
        }



    },
};