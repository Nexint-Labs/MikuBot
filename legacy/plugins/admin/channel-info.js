const {
    InteractionContextType,
    SlashCommandBuilder,
    ChannelType
} = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "mod",

    helpMenu: [
        "- /channel-info: Displays information about a channel."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("channel-info")
        .setDescription("View information about a channel.")
        .addChannelOption(option =>
            option
                .setName("channel")
                .setDescription("The channel to view."))
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {

        let channel = interaction.options.getChannel("channel");

        if (channel === null) {
            channel = interaction.channel;
        }

        if (!channel) {
            await replyContainer(
                interaction,
                "Channel Information",
                ["Could not retrieve channel information."],
                "warn"
            );
            return;
        }

        await interaction.deferReply();

        const permissions = channel.permissionsFor(interaction.member);

        if (!permissions || !permissions.has("ViewChannel")) {
            await replyContainer(
                interaction,
                "Channel Information",
                ["You cannot view this channel."],
                "warn"
            );
            return;
        }

        const channelTypes = {
            [ChannelType.GuildText]: "Text Channel",
            [ChannelType.GuildVoice]: "Voice Channel",
            [ChannelType.GuildCategory]: "Category",
            [ChannelType.GuildAnnouncement]: "Announcement Channel",
            [ChannelType.AnnouncementThread]: "Announcement Thread",
            [ChannelType.PublicThread]: "Public Thread",
            [ChannelType.PrivateThread]: "Private Thread",
            [ChannelType.GuildStageVoice]: "Stage Channel",
            [ChannelType.GuildForum]: "Forum Channel",
            [ChannelType.GuildMedia]: "Media Channel"
        };

        let channelType = channelTypes[channel.type];

        if (!channelType) {
            channelType = "Unknown";
        }

        const description = [
            `**Channel:** <#${channel.id}>`,
            `**Name:** ${channel.name}`,
            `**ID:** \`${channel.id}\``,
            `**Type:** ${channelType}`,
            `**Created:** <t:${Math.floor(channel.createdTimestamp / 1000)}:F>`
        ];

        // Parent channel or category.
        if (channel.parentId) {
            description.push(
                `**Parent:** <#${channel.parentId}>`
            );
        }

        // Channel topic.
        if ("topic" in channel && channel.topic) {
            description.push(
                `**Topic:** ${channel.topic}`
            );
        }

        // Age restriction.
        if ("nsfw" in channel) {

            let nsfw = "No";

            if (channel.nsfw) {
                nsfw = "Yes";
            }

            description.push(
                `**Age Restricted:** ${nsfw}`
            );
        }

        // Slowmode.
        if ("rateLimitPerUser" in channel) {

            let slowmode = "Disabled";

            if (channel.rateLimitPerUser > 0) {
                slowmode = `${channel.rateLimitPerUser} second(s)`;
            }

            description.push(
                `**Slowmode:** ${slowmode}`
            );
        }

        // Voice channel information.
        if (channel.isVoiceBased()) {

            let userLimit = "Unlimited";

            if (channel.userLimit > 0) {
                userLimit = `${channel.userLimit}`;
            }

            description.push(
                `**Bitrate:** ${channel.bitrate / 1000} kbps`,
                `**User Limit:** ${userLimit}`,
                `**Connected Members:** ${channel.members.size}`
            );
        }

        // Thread information.
        if (channel.isThread()) {

            let archived = "No";
            let locked = "No";

            if (channel.archived) {
                archived = "Yes";
            }

            if (channel.locked) {
                locked = "Yes";
            }

            description.push(
                `**Archived:** ${archived}`,
                `**Locked:** ${locked}`
            );

            if (channel.ownerId) {
                description.push(
                    `**Owner:** <@${channel.ownerId}>`
                );
            }
        }

        // Category information.
        if (channel.type === ChannelType.GuildCategory) {
            description.push(
                `**Channels:** ${channel.children.cache.size}`
            );
        }

        await replyContainer(
            interaction,
            "Channel Information",
            description,
            "info"
        );
    }
};