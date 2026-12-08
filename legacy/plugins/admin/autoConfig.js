const { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, ChannelType } = require("discord.js");
const { querySettings, setSetting } = require("../../functions/portableModeration.js");
const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName("automod")
        .setDescription("Configure local automatic moderation.")
        .setContexts(InteractionContextType.Guild)
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand(subcommand =>
            subcommand.setName("view").setDescription("View current configuration."))
        .addSubcommand(subcommand =>
            subcommand.setName("toggle").setDescription("Configure link or invite filtering.")
                .addStringOption(option =>
                    option.setName("category").setDescription("Filter type.").setRequired(true)
                        .addChoices({ name: "Links", value: "links" }, { name: "Invites", value: "invite" }))
                .addBooleanOption(option =>
                    option.setName("enabled").setDescription("Enable this filter.").setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand.setName("spam").setDescription("Configure spam protection.")
                .addBooleanOption(option =>
                    option.setName("enabled").setDescription("Enable spam protection.").setRequired(true))
                .addIntegerOption(option =>
                    option.setName("log").setDescription("Log threshold.").setMinValue(1).setMaxValue(100))
                .addIntegerOption(option =>
                    option.setName("delete").setDescription("Delete threshold.").setMinValue(1).setMaxValue(100))
                .addIntegerOption(option =>
                    option.setName("warn").setDescription("Warn threshold.").setMinValue(1).setMaxValue(100))
                .addIntegerOption(option =>
                    option.setName("window").setDescription("Window in seconds.").setMinValue(1).setMaxValue(60)))
        .addSubcommand(subcommand =>
            subcommand.setName("word").setDescription("Add or remove a blocked word.")
                .addStringOption(option =>
                    option.setName("word").setDescription("Word or phrase.").setMaxLength(100).setRequired(true))
                .addBooleanOption(option =>
                    option.setName("enabled").setDescription("Add or remove the rule.").setRequired(true))
                .addBooleanOption(option =>
                    option.setName("strict").setDescription("Match whole words."))
                .addChannelOption(option =>
                    option.setName("channel").setDescription("Omit for server-wide filtering.")))
        .addSubcommand(subcommand =>
            subcommand.setName("bypass").setDescription("Configure a channel exemption.")
                .addStringOption(option =>
                    option.setName("category").setDescription("Filter type.").setRequired(true)
                        .addChoices({ name: "Links", value: "bypassLinks" }, { name: "Invites", value: "bypassInvite" }))
                .addChannelOption(option =>
                    option.setName("channel").setDescription("Exempt channel.").setRequired(true))
                .addBooleanOption(option =>
                    option.setName("enabled").setDescription("Enable exemption.").setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand.setName("honeypot").setDescription("Configure an automatic softban channel.")
                .addChannelOption(option =>
                    option.setName("channel").setDescription("Omit to disable.").addChannelTypes(ChannelType.GuildText)))
        .addSubcommand(subcommand =>
            subcommand.setName("welcome").setDescription("Configure join or leave messages.")
                .addStringOption(option =>
                    option.setName("event").setDescription("Member event.").setRequired(true)
                        .addChoices({ name: "Join", value: "join" }, { name: "Leave", value: "leave" }))
                .addChannelOption(option =>
                    option.setName("channel").setDescription("Omit to disable.").addChannelTypes(ChannelType.GuildText))
                .addStringOption(option =>
                    option.setName("message").setDescription("Message with template placeholders.").setMaxLength(1500))),

    async execute(interaction) {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
            return await interaction.reply({ content: "Permission denied.", ephemeral: true });
        }
        await interaction.deferReply();
        const options = interaction.options;
        const subcommand = options.getSubcommand();
        const guildId = interaction.guildId;
        const config = await querySettings(guildId);
        if (subcommand === "view") {
            const lines = [];
            for (const name of Object.keys(config)) {
                if (config[name] !== null) {
                    lines.push(name + ": " + JSON.stringify(config[name]));
                }
            }
            return await replyContainer(interaction, "Automod", lines.length ? lines : ["All filters disabled."], "info");
        }
        if (subcommand === "toggle") {
            await setSetting(guildId, options.getString("category"), options.getBoolean("enabled"));
        } else if (subcommand === "spam") {
            let value = null;
            if (options.getBoolean("enabled")) {
                value = {
                    log: options.getInteger("log") ?? 4,
                    delete: options.getInteger("delete") ?? 6,
                    warn: options.getInteger("warn") ?? 7,
                    window: options.getInteger("window") ?? 2
                };
                if (value.log > value.delete || value.delete > value.warn) {
                    return await replyContainer(interaction, "Automod", ["Thresholds must be ordered: log <= delete <= warn."], "warn");
                }
            }
            await setSetting(guildId, "spam", value);
        } else if (subcommand === "word") {
            const word = options.getString("word").trim().toLowerCase();
            if (!word) {
                return await replyContainer(interaction, "Automod", ["Enter a nonempty word."], "warn");
            }
            const channelId = options.getChannel("channel")?.id ?? null;
            let value = null;
            if (options.getBoolean("enabled")) {
                value = { word, channelId, strict: options.getBoolean("strict") ?? false };
            }
            await setSetting(guildId, "word:" + (channelId ?? "global") + ":" + word, value);
        } else if (subcommand === "bypass") {
            const category = options.getString("category");
            const id = options.getChannel("channel").id;
            const channels = [];
            for (const channelId of config[category] ?? []) {
                if (channelId !== id) {
                    channels.push(channelId);
                }
            }
            if (options.getBoolean("enabled")) {
                channels.push(id);
            }
            await setSetting(guildId, category, channels);
        } else if (subcommand === "honeypot") {
            const channel = options.getChannel("channel");
            if (channel && (!interaction.memberPermissions.has(PermissionFlagsBits.BanMembers) || !interaction.appPermissions.has(PermissionFlagsBits.BanMembers))) {
                return await replyContainer(interaction, "Automod", ["Both you and the bot need Ban Members permission."], "warn");
            }
            await setSetting(guildId, "honeypot", channel?.id ?? null);
        } else if (subcommand === "welcome") {
            const channel = options.getChannel("channel");
            const message = options.getString("message");
            let value = null;
            if (channel) {
                if (!message) {
                    return await replyContainer(interaction, "Automod", ["Provide a message template."], "warn");
                }
                value = { channelId: channel.id, message };
            }
            await setSetting(guildId, options.getString("event"), value);
        }
        await replyContainer(interaction, "Automod", ["Configuration saved locally."], "info");
    }
};
