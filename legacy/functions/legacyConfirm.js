const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } = require("discord.js");

const confirm = async function (interaction, content) {
    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("cancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("confirm").setLabel("Confirm").setStyle(ButtonStyle.Danger)
    );
    const message = await interaction.editReply({ content, components: [row] });
    try {
        const confirmation = await message.awaitMessageComponent({
            componentType: ComponentType.Button,
            filter: i => i.user.id === interaction.user.id,
            time: 30000
        });
        await confirmation.update({ components: [] });
        return confirmation.customId === "confirm";
    } catch (error) {
        if (error.code !== "InteractionCollectorError") {
            console.error(error);
        }
        await interaction.editReply({ components: [] }).catch(() => {});
        return false;
    }
};

module.exports = { confirm };
