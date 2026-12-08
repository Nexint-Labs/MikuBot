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
        "- /nickname: Changes or resets a member's nickname."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("nickname")
        .setDescription("Change a member's nickname.")
        .addUserOption(option =>
            option
                .setName("user")
                .setDescription("The member whose nickname will be changed.")
                .setRequired(true))
        .addStringOption(option =>
            option
                .setName("nickname")
                .setDescription("The new nickname. Leave blank to reset.")
                .setMaxLength(32))
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageNicknames)
        .setContexts(InteractionContextType.Guild),

    async execute(interaction) {

        const targetUser = interaction.options.getUser("user", true);
        const nickname = interaction.options.getString("nickname");

        // Check permissions.
        if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageNicknames)) {
            await replyContainer(
                interaction,
                "Nickname",
                ["You don't have permission to manage nicknames."],
                "warn"
            );
            return;
        }

        if (!interaction.appPermissions.has(PermissionFlagsBits.ManageNicknames)) {
            await replyContainer(
                interaction,
                "Nickname",
                ["I don't have permission to manage nicknames!"],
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
                "Nickname",
                ["That user is not in this server."],
                "warn"
            );
            return;
        }

        // Check moderator hierarchy.
        if (
            interaction.guild.ownerId !== interaction.user.id &&
            interaction.user.id !== targetUser.id &&
            interaction.member.roles.highest.comparePositionTo(targetMember.roles.highest) <= 0
        ) {
            await replyContainer(
                interaction,
                "Nickname",
                ["You cannot change the nickname of someone with an equal or higher role."],
                "warn"
            );
            return;
        }

        // Check bot hierarchy.
        if (!targetMember.manageable) {
            await replyContainer(
                interaction,
                "Nickname",
                ["I cannot manage this member!"],
                "warn"
            );
            return;
        }

        const oldNickname = targetMember.displayName;

        // Update the nickname.
        try {
            await targetMember.setNickname(
                nickname,
                `Nickname changed by ${interaction.user.username}`
            );
        } catch (error) {
            await replyContainer(
                interaction,
                "Nickname",
                [`Failed to change nickname: ${error.message}`],
                "warn"
            );
            return;
        }

        let description;

        if (nickname === null) {
            description = `Reset the nickname of <@${targetUser.id}>.`;
        } else {
            description = `Changed the nickname of <@${targetUser.id}> to ${nickname}.`;
        }

        await replyContainer(
            interaction,
            "Nickname",
            [description],
            "info"
        );

        await moderateContainer(
            interaction.client,
            interaction.guildId,
            "info",
            `**Nickname Changed**\n` +
            `Moderator: <@${interaction.user.id}>\n` +
            `User: <@${targetUser.id}>\n` +
            `Previous Name: ${oldNickname}\n` +
            `New Name: ${targetMember.displayName}`
        );
    }
};