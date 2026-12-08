const { SlashCommandBuilder, MessageFlags, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { infoColor, footerText, embedIconURL } = require("../../config.js");

module.exports = {
    cooldown: 3,
    data: new SlashCommandBuilder()
        .setName("help")
        .setDescription("Need help tinkering?")
        .setIntegrationTypes([0, 1])
        .setContexts([0, 1, 2]),

    async execute(interaction) {
        const commands = [];
        for (const command of interaction.client.commands.values()) {
            const data = command.data.toJSON();
            if (data.type && data.type !== 1) continue;
            if (data.default_member_permissions != null) {
                if (!interaction.memberPermissions?.has(BigInt(data.default_member_permissions))) continue;
            }
            if (!interaction.guildId && data.contexts && !data.contexts.includes(1) && !data.contexts.includes(2)) continue;
            commands.push("/" + data.name + ": " + data.description);
        }
        commands.sort();

        let page = 1;
        const pageSize = 10;
        const maxPage = Math.max(1, Math.ceil(commands.length / pageSize));

        const store = function () {
            let description = "";
            for (let i = (page - 1) * pageSize; i < Math.min(page * pageSize, commands.length); i++) {
                description += commands[i] + "\n";
            }
            return new EmbedBuilder()
                .setTitle("Help")
                .setDescription(description + "\n--- Page (" + page + "/" + maxPage + ") ---")
                .setColor(infoColor)
                .setTimestamp()
                .setFooter({ text: footerText, iconURL: embedIconURL });
        };

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("back").setLabel("<--").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("prev").setLabel("<").setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId("next").setLabel(">").setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId("max").setLabel("-->").setStyle(ButtonStyle.Secondary)
        );

        await interaction.reply({ embeds: [store()], components: [row], flags: MessageFlags.Ephemeral });
        const message = await interaction.fetchReply();
        const collector = message.createMessageComponentCollector({
            filter: i => i.user.id === interaction.user.id,
            time: 120000
        });
        collector.on("collect", async confirmation => {
            try {
                if (confirmation.customId === "back") {
                    page = 1;
                } else if (confirmation.customId === "prev") {
                    page -= 1;
                    if (page < 1) page = maxPage;
                } else if (confirmation.customId === "next") {
                    page += 1;
                    if (page > maxPage) page = 1;
                } else if (confirmation.customId === "max") {
                    page = maxPage;
                }
                await confirmation.update({ embeds: [store()], components: [row] });
            } catch (error) {
                console.error(error);
            }
        });
        collector.on("end", () => {
            void interaction.editReply({ components: [] }).catch(() => {});
        });
    }
};
