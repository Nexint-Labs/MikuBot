
const { queryItem, convItem, bankCheck, updateMulti, queryItemName, queryMulti } = require('./currency.js');
const { abbrevBalance } = require('./abbrevValues.js');
const { addCommandsUsed } = require('./usageData.js');
const { embed, embedPlusDesc } = require('./embed.js');
const { openLootBox } = require('./lootBox.js');
const { dmNotify } = require('./notify.js');
const { devMode, devMsg, devID } = require('../config.js');
const useItem = async function (itemList, interaction, qty, confirmation, guildMember, response) {

    // Use items
    let item = await convItem(itemList.name);
    itemList.value -= qty;
    await itemList.save();
    let msg = `Ate ${(await abbrevBalance(qty)).displayValue} ${item.name}(s), and nothing happened.\nYour new ${item.name} balance: ${(await abbrevBalance(itemList.value)).displayValue} (s).`;

    // Edit reply?
    let editReply = false;
    switch (itemList.name) {

        // Multiplier (Sushi)
        case "4":
            itemList.value += qty;
            await itemList.save();
            let multiUser = await queryMulti(guildMember, "sushi", 1.2, "sushi", undefined)
            if (multiUser.value < 1) {
                multiUser.value += 1;
                itemList.value -= 1;
                await itemList.save();
                await multiUser.save();
                await updateMulti(guildMember);
                msg = `Ate ${(await abbrevBalance(qty)).displayValue} ${item.name}(s), and your multiplier increased by 1.2x.\nYour new ${item.name} balance: ${(await abbrevBalance(itemList.value)).displayValue} (s).`;
            } else {
                msg = "Nothing happened. Your multiplier is greater than 1."
                await confirmation.update({ content: msg, components: [] });
                return;
            }
            break;

        // Bank note (Case 3)
        case "3":
            // Increase banknote size
            let bankUser = await bankCheck(guildMember);
            let bankValue = 500000 * ((Math.random() / 5) + 0.9);
            bankUser.maxValue += bankValue * qty;
            await bankUser.save();
            await itemList.save();
            msg = `Bank balance increased by ${((await abbrevBalance(bankValue * qty))).displayValue} coins.\nNew Bank balance: ${((await abbrevBalance(bankUser.value))).displayValue} / ${((await abbrevBalance(bankUser.maxValue))).displayValue}\nNew banknote amount: ${itemList.value}`
            break;

        // Loot boxes code (should work for N size lootboxes)
        case "200":
        case "201":
            if (qty > 100000000) {
                let userEmbed = await embed("Item Limit", "You cannot use more than 100 million lootboxes.\n-# How did you even get that?", null, null);
                itemList.value += qty;
                await itemList.save();
                await confirmation.update({ content: "", embeds: [userEmbed], components: [] });
                return;
            }
            let userEmbed = await embed("Item being used.", "Opening Lootboxes...", null, null);
            await confirmation.update({ content: "", embeds: [userEmbed], components: [] });

            // toggle edit reply
            editReply = true;

            // open lootboxes
            let itemNames = [];
            let itemQty = [];
            let itemNewBal = [];

            const items = await openLootBox(itemList.name, qty);

            for (let i = 0; i < items.ids.length; i++) {
                let itemList2 = await queryItem(items.ids[i], guildMember);
                itemList2.value += items.qty[i];
                let newItem = await convItem(itemList2.name);
                await itemList2.save();

                // push values
                itemNames.push(newItem.name);
                itemNewBal.push(itemList2.value);

            }
            itemQty = items.qty
            msg = `You opened ${qty} ${item.name}, and got the following:`
            for (let i = 0; i < itemNames.length; i++) {
                msg += `\n- ${itemNames[i]}: ${((await abbrevBalance(itemQty[i]))).displayValue} (New Amount: ${((await abbrevBalance(itemNewBal[i]))).displayValue} ${itemNames[i]} (s));`
            }
            msg += `\nYou now have ${(await abbrevBalance(itemList.value)).displayValue}  ${item.name} (s).`
    }
    if (devMode) {
        msg += "\n-# " + devMsg;
    }

    // Analytics
    addCommandsUsed(interaction.user);

    // form embed
    let userEmbed = await embed("Item used!", msg, null, null);
    // send messages
    if (editReply) {
        await confirmation.editReply({ content: "", embeds: [userEmbed], components: [] });

    } else {
        await confirmation.update({ content: "", embeds: [userEmbed], components: [] });

    }
    let result = await dmNotify(guildMember, `You have used ${(await abbrevBalance(qty)).displayValue} ${item.name}(s) in the channel ${response.resource.message.url}!\nYour new balance: ${(await abbrevBalance(itemList.value)).displayValue} ${item.name}(s).`, null, null)
    if (result !== 0 && result.rawError.message != "Cannot send messages to this user") {
        throw result;
    }
}



module.exports = {
    useItem
};