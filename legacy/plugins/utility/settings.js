const { SlashCommandBuilder, MessageFlags } = require("discord.js");
const { Sequelize, DataTypes, Transaction } = require("sequelize");
const { replyContainer } = require("../../functions/portableReply.js");

const fundb = new Sequelize({
    dialect: "sqlite",
    storage: "fundb.sqlite",
    logging: false
});

// Reuse the original notification preference table, rather than duplicating it.
const notify = fundb.define("notify", {
    userId: DataTypes.STRING
});

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName("settings")
        .setDescription("Manage your personal settings.")
        .addSubcommand(subcommand =>
            subcommand.setName("view").setDescription("View your current settings."))
        .addSubcommand(subcommand =>
            subcommand.setName("set").setDescription("Change a setting.")
                .addStringOption(option =>
                    option.setName("setting").setDescription("Setting to change.").setRequired(true)
                        .addChoices({ name: "DM Notifications", value: "dmNotify" }))
                .addStringOption(option =>
                    option.setName("value").setDescription("New value.").setRequired(true)
                        .addChoices({ name: "Enabled", value: "true" }, { name: "Disabled", value: "false" }))),

    async execute(interaction) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await notify.sync();

        const userId = interaction.user.id;
        if (interaction.options.getSubcommand() === "set") {
            const enabled = interaction.options.getString("value") === "true";
            await fundb.transaction({ type: Transaction.TYPES.IMMEDIATE }, async transaction => {
                if (enabled) {
                    await notify.destroy({ where: { userId }, transaction });
                } else {
                    await notify.findOrCreate({ where: { userId }, transaction });
                }
            });
        }

        const record = await notify.findOne({ where: { userId } });
        let value = "Enabled";
        if (record) {
            value = "Disabled";
        }
        await replyContainer(interaction, "Your Settings", ["**DM Notifications:** " + value], "info");
    }
};
