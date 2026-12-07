const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { embed } = require('../../functions/embed.js');

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('teto-bot')
        .setDescription('Advertising our partner bot, TetoBot!')
        .setIntegrationTypes([0, 1])
        .setContexts([0, 1, 2]),
    async execute(interaction) {
        // Defer reply
        const response = await interaction.deferReply({
            withResponse: true,
            flags: MessageFlags.Ephemeral,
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

        // Teto advertising message
        let msg = await embed("Teto", "Install our partner bot, built on the same code as MikuBot, TetoBot! / https://discord.com/oauth2/authorize?client_id=1502561636513480724", null, null);
        await interaction.editReply({
            embeds: [msg],
            flags: MessageFlags.Ephemeral
        });
        return;
    }
};