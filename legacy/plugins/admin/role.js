const {
    InteractionContextType,
    PermissionFlagsBits,
    SlashCommandBuilder
} = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");
const { moderateContainer } = require("../../functions/portableModeration.js");

module.exports = {
    module: "mod",

    helpMenu: [
        "- /role add: Gives a role to a member.",
        "- /role remove: Removes a role from a member."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("role")
        .setDescription("Manage a member's roles.")
        .addSubcommand(subcommand =>
            subcommand
                .setName("add")
                .setDescription("Give a role to a member.")
                .addUserOption(option =>
                    option
                        .setName("user")
                        .setDescription("The member.")
                        .setRequired(true))
                .addRoleOption(option =>
                    option
                        .setName("role")
                        .setDescription("The role to give.")
                        .setRequired(true)))
        .addSubcommand(subcommand =>
            subcommand
                .setName("remove")
                .setDescription("Remove a role from a member.")
                .addUserOption(option =>
                    option
                        .setName("user")
                        .setDescription("The member.")
                        .setRequired(true))
                .addRoleOption(option =>
                    option
                        .setName("role")
                        .setDescription("The role to remove.")
                        .setRequired(true)))
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {

        const action = interaction.options.getSubcommand();
        const targetUser = interaction.options.getUser("user", true);
        const role = interaction.options.getRole("role", true);

        // Check permissions.
        if (!interaction.inCachedGuild()) {
            await replyContainer(
                interaction,
                "Role",
                ["This command only works in servers."],
                "warn"
            );
            return;
        }

        if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageRoles)) {
            await replyContainer(
                interaction,
                "Role",
                ["You don't have permission to manage roles."],
                "warn"
            );
            return;
        }

        if (!interaction.appPermissions.has(PermissionFlagsBits.ManageRoles)) {
            await replyContainer(
                interaction,
                "Role",
                ["I don't have permission to manage roles!"],
                "warn"
            );
            return;
        }

        await interaction.deferReply();

        const targetMember =
            await interaction.guild.members.fetch(targetUser.id).catch(() => null);

        if (targetMember === null) {
            await replyContainer(
                interaction,
                "Role",
                ["That user is not in this server."],
                "warn"
            );
            return;
        }

        // Check whether the role can be assigned manually.
        if (role.id === interaction.guild.id || role.managed) {
            await replyContainer(
                interaction,
                "Role",
                ["This role cannot be manually assigned or removed."],
                "warn"
            );
            return;
        }

        // Check moderator hierarchy.
        if (interaction.guild.ownerId !== interaction.user.id) {

            const highestRole = interaction.member.roles.highest;

            if (highestRole.comparePositionTo(role) <= 0) {
                await replyContainer(
                    interaction,
                    "Role",
                    ["You cannot manage a role equal to or higher than your own."],
                    "warn"
                );
                return;
            }

            if (
                targetUser.id !== interaction.user.id &&
                highestRole.comparePositionTo(targetMember.roles.highest) <= 0
            ) {
                await replyContainer(
                    interaction,
                    "Role",
                    ["You cannot manage someone with an equal or higher role."],
                    "warn"
                );
                return;
            }

            if (targetUser.id === interaction.guild.ownerId) {
                await replyContainer(
                    interaction,
                    "Role",
                    ["You cannot manage the server owner."],
                    "warn"
                );
                return;
            }

            // Prevent granting permissions the moderator does not possess.
            if (
                action === "add" &&
                !interaction.member.permissions.has(role.permissions)
            ) {
                await replyContainer(
                    interaction,
                    "Role",
                    ["You cannot grant permissions that you do not possess."],
                    "warn"
                );
                return;
            }
        }

        // Check bot hierarchy.
        if (!role.editable || !targetMember.manageable) {
            await replyContainer(
                interaction,
                "Role",
                ["I cannot manage this role or member!"],
                "warn"
            );
            return;
        }

        let description;

        try {

            if (action === "add") {

                if (targetMember.roles.cache.has(role.id)) {
                    await replyContainer(
                        interaction,
                        "Role",
                        ["This member already has that role."],
                        "info"
                    );
                    return;
                }

                await targetMember.roles.add(
                    role,
                    `Role assigned by ${interaction.user.username}`
                );

                description = `Gave <@&${role.id}> to <@${targetUser.id}>.`;

            } else if (action === "remove") {

                if (!targetMember.roles.cache.has(role.id)) {
                    await replyContainer(
                        interaction,
                        "Role",
                        ["This member does not have that role."],
                        "info"
                    );
                    return;
                }

                await targetMember.roles.remove(
                    role,
                    `Role removed by ${interaction.user.username}`
                );

                description = `Removed <@&${role.id}> from <@${targetUser.id}>.`;
            }

        } catch (error) {
            await replyContainer(
                interaction,
                "Role",
                [`Failed to manage role: ${error.message}`],
                "warn"
            );
            return;
        }

        await replyContainer(
            interaction,
            "Role",
            [description],
            "info"
        );

        await moderateContainer(
            interaction.client,
            interaction.guildId,
            "info",
            `**Role Updated**\n` +
            `Moderator: <@${interaction.user.id}>\n` +
            description
        );
    }
};