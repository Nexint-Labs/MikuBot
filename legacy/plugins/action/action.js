const Sequelize = require('sequelize');
const { dmNotify } = require('../../functions/notify.js');
const { SlashCommandBuilder, MessageFlags, InteractionContextType } = require('discord.js');
const { klipyKey } = require('../../config.js');
const { searchGif } = require('../../functions/gifs.js');
const { embed } = require('../../functions/embed.js');
const { optOutChk } = require('../../functions/optOut.js');
const { addCommandsUsed } = require('../../functions/usageData.js');
const { expGain } = require('../../functions/currency.js');

const fundb = new Sequelize('database', 'user', 'password', {
    host: 'localhost',
    dialect: 'sqlite',
    logging: false,
    // SQLite only
    storage: 'fundb.sqlite',
});

const action = fundb.define('action', {
    userId: {
        type: Sequelize.STRING,
    },
    actionId: {
        type: Sequelize.STRING,
    },
    type: {
        type: Sequelize.STRING,
    },
    value: {
        type: Sequelize.INTEGER,
    },
});

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('action')
        .setDescription('Performs an action towards someone!')
        .addStringOption(option =>
            option
                .setName('action')
                .setDescription('Which action?')
                .setRequired(true)
                .addChoices(
                    { name: 'Poke', value: 'poke' },
                    { name: 'Boop', value: 'boop' },
                    { name: 'Hug', value: 'hug' },
                    { name: 'Pat', value: 'pat' },
                    { name: 'Kill', value: 'kill' },
                    { name: 'Punch', value: 'punch' },
                    { name: 'Kick', value: 'kick' },
                    { name: 'Wave', value: 'wave' },
                    { name: 'Bonk', value: 'bonk' },
                    { name: 'Squeeze', value: 'squeeze' },
                    { name: 'Cuddle', value: 'cuddle' },
                ))
        .addUserOption(option =>
            option
                .setName('user')
                .setRequired(true)
                .setDescription('The person to perform this action to.'))
        .addBooleanOption(option =>
            option
                .setName('notify')
                .setDescription('Whether or not to notify the person. Defaults to false.'))
        .setIntegrationTypes([0, 1])
        .setContexts([0, 1, 2]),
    async execute(interaction) {
        const embedMessage = await interaction.deferReply({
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

        // Check for klipy key
        if (klipyKey == "") {
            await interaction.editReply({
                content: "The bot owner didn't set up an API key for Klipy.",
                flags: MessageFlags.Ephemeral
            });
            return;
        }

        // check for stuff
        if (interaction.user.id == interaction.options.getUser("user").id && interaction.options.getString("action") == "kill") {
			const embeds = await embed("Kill Action", "You can't use the \"kill\" action on yourself.\n\n-# If you're feeling like this in real life, contact the Suicide Hotline: https://988.ca/", null, null)
			await interaction.editReply({
				embeds: [embeds], withResponse: true
			});
			return;
		}

        // Opt-out check
        let optedOut = await optOutChk(interaction.user, interaction.options.getUser("user"));
        const actionProcessed = interaction.options.getString("action");

        // Add to analytics
        addCommandsUsed(interaction.user);

        // Level Gain (50/50)
        if (interaction.guild != null && Math.random() > 0.5) {
            await expGain(interaction.user);
        }

        // Search for gif
        const results = await searchGif("anime " + actionProcessed)

        // Description?
        let description = `One of you has opted out of data collection.\n-# Via Klipy API. Outputs are not monitored.`;
        if (!optedOut) {
            const [findAction, created] = await action.findOrCreate({
                where: {
                    userId: interaction.user.id,
                    actionId: interaction.options.getUser("user").id,
                    type: interaction.options.getString("action"),
                },
                defaults: {
                    value: 0,
                },
            });
            findAction.value += 1;
            await findAction.save();
            description = `${interaction.user.displayName} has ${actionProcessed}'d ${interaction.options.getUser("user").displayName} ${findAction.value} time(s)!\n-# Via Klipy API. Outputs are not monitored.`;
        }

        // Title?
        let title = `${interaction.user.displayName} ${actionProcessed}s ${interaction.options.getUser("user").displayName}`;

        // Send Embed!
        const actionEmbed = await embed(title, description, results.url, results.shortURL)
        await interaction.editReply({
            embeds: [actionEmbed], withResponse: true
        });

        // DM Notify
        let notifdesc = `${interaction.user.displayName} ${actionProcessed}'d you in the channel ${embedMessage.resource.message.url}!`;
        let notify = interaction.options.getBoolean("notify");
        if (notify == null) {
            notify = false;
        }
        if (notify && interaction.contextType !== InteractionContextType.PrivateChannel) {
            await dmNotify(interaction.options.getUser("user"), notifdesc, results.shortURL, results.url);
        }
        return;
    }
};