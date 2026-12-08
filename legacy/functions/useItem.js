const { convItem, consumeItem } = require("./currency.js");
const { embed } = require("./embed.js");
const { openLootBox } = require("./lootBox.js");
const { addCommandsUsed } = require("./usageData.js");
const { optOutIntChk } = require("./optOutIntChk.js");

const useItem = async function (itemList, interaction, qty, confirmation, guildMember) {
    const item = await convItem(itemList.name);
    if (guildMember.id !== interaction.user.id || await optOutIntChk(guildMember) === -1 || !item || !item.effects.consumable || !Number.isSafeInteger(qty) || qty < 1 || ((item.id === 200 || item.id === 201) && qty > 1000000)) {
        await confirmation.update({content: "Invalid item or quantity (lootboxes limited to 1 million).", embeds: [], components: []});
        return;
    }
    await confirmation.deferUpdate();
    let rewards;
    if (item.id === 200 || item.id === 201) rewards = await openLootBox(String(item.id), qty);
    const result = await consumeItem(guildMember, item.id, qty, rewards);
    if (!result) {
        await confirmation.editReply({content: "Insufficient items.", embeds: [], components: []});
        return;
    }
    const msg = "Used " + qty.toLocaleString() + " " + item.name + ".\n" + result.message + "\nRemaining: " + result.remaining.toLocaleString();
    await confirmation.editReply({content: "", embeds: [await embed("Item used!", msg, null, null)], components: []});
    await addCommandsUsed(interaction.user);
};
module.exports = {useItem};
