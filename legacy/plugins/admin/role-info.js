const {
    InteractionContextType,
    SlashCommandBuilder
} = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "mod",

    helpMenu: [
        "- /role-info: Displays information about a role."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("role-info")
        .setDescription("View information about a role.")
        .addRoleOption(option =>
            option
                .setName("role")
                .setDescription("The role to view.")
                .setRequired(true))
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {

        const role = interaction.options.getRole("role", true);

        await interaction.deferReply();

        // Role properties.
        let mentionable = "No";
        let hoisted = "No";
        let managed = "No";

        if (role.mentionable) {
            mentionable = "Yes";
        }

        if (role.hoist) {
            hoisted = "Yes";
        }

        if (role.managed) {
            managed = "Yes";
        }

        const description = [
            `**Role:** <@&${role.id}>`,
            `**Name:** ${role.name}`,
            `**ID:** \`${role.id}\``,
            `**Color:** ${role.hexColor}`,
            `**Position:** ${role.position}`,
            `**Cached Members:** ${role.members.size}`,
            `**Created:** <t:${Math.floor(role.createdTimestamp / 1000)}:F>`,
            `**Mentionable:** ${mentionable}`,
            `**Displayed Separately:** ${hoisted}`,
            `**Managed by Integration:** ${managed}`
        ];

        // Retrieve role permissions.
        const permissions = role.permissions.toArray();
        const permissionList = [];

        for (const permission of permissions) {

            // Convert ManageMessages to Manage Messages.
            const permissionName = permission.replace(
                /([a-z])([A-Z])/g,
                "$1 $2"
            );

            permissionList.push(permissionName);
        }

        if (permissionList.length === 0) {
            description.push(
                "**Permissions:** None"
            );
        } else {
            description.push(
                `**Permissions:**\n${permissionList.join(", ")}`
            );
        }

        // Retrieve the role icon, if available.
        const icon = role.iconURL();
        let thumbnail = null;

        if (icon) {
            thumbnail = {
                desc: role.name,
                url: icon
            };
        }

        await replyContainer(
            interaction,
            "Role Information",
            description,
            "info",
            thumbnail
        );
    }
};