const { convItem, consumeItem } = require("./currency.js");
const { embed } = require("./embed.js");
const { addCommandsUsed } = require("./usageData.js");
const { optOutIntChk } = require("./optOutIntChk.js");

const useItem = async function (itemList, interaction, qty, confirmation, guildMember) {
    const item = await convItem(itemList.name);
    const invalid = !item?.effects?.consumable || !Number.isSafeInteger(qty) || qty < 1;
    const tooManyBoxes = item && (item.id === 200 || item.id === 201) && qty > 1000000;

    if (guildMember.id !== interaction.user.id || await optOutIntChk(guildMember) === -1 || invalid || tooManyBoxes) {
        const message = await embed("Use Item", "Invalid item or quantity (lootboxes limited to 1 million).", null, null);
        await confirmation.update({ embeds: [message], components: [] });
        return;
    }

    await confirmation.deferUpdate();
    const result = await consumeItem(guildMember, item.id, qty);
    if (!result) {
        const message = await embed("Use Item", "Insufficient items.", null, null);
        await confirmation.editReply({ embeds: [message], components: [] });
        return;
    }

    const description = "Used " + qty.toLocaleString() + " " + item.name + ".\n" + result.message +
        "\nRemaining: " + result.remaining.toLocaleString();
    const message = await embed("Item used!", description.slice(0, 4096), null, null);
    await confirmation.editReply({ embeds: [message], components: [] });
    await addCommandsUsed(interaction.user);
};

module.exports = { useItem };
