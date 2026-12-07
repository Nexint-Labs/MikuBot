const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { embed } = require('../../functions/embed.js');
const { getLootBox } = require('../../functions/lootBox.js');
const { optOutIntChk } = require('../../functions/optOutIntChk.js');
const { abbrevBalance } = require('../../functions/abbrevValues.js');
const { devMode, devMsg } = require('../../config.js');

const { queryItem, convItem, bankCheck, updateMulti, queryItemName, queryMulti } = require('../../functions/currency.js');

module.exports = {
    cooldown: 5,
    data: new SlashCommandBuilder()
        .setName('lootbox')
        .setDescription('View lootbox odds!')
        .addStringOption(option =>
            option
                .setName('name')
                .setRequired(true)
                .setDescription('The item name to give.'))
        .addIntegerOption(option =>
            option
                .setName('id')
                .setDescription('The item ID to give. Overrides name.')),
    async execute(interaction) {
        // Defer reply
        const response = await interaction.deferReply({
            withResponse: true
        });

        const { isBlacklisted } = require('../../functions/blacklist.js');
        const { server } = require('../../config.js');
        if (await isBlacklisted(interaction.user.id, server)) {
            let msg = await embed("Warning", "You have been blacklisted from all Nexint services.", null, null);
            await interaction.editReply({
                embeds: [msg]
            });
            return;
        }

        let guildMember = interaction.user;
        let value = await optOutIntChk(guildMember);
        if (value == -1) {
            let userEmbed = await embed("Use Item", "This person is opted out. Balance commands will not work.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        // lootbox
        let id = interaction.options.getInteger("id");
        let itemList;
        if (id === null) {
            itemList = await queryItemName(interaction.options.getString("name"), guildMember);
        } else {
            itemList = await queryItem(interaction.options.getInteger("id"), guildMember);
        }

        // Make sure user has enough of the item, and that item actually exists
        if (itemList === undefined) {
            let userEmbed = await embed("Use Item", "This item does not exist.", null, null);
            await interaction.editReply({
                embeds: [userEmbed]
            });
            return;
        }

        let item = await convItem(itemList.name);
        let lootBox = item.id;

        switch (lootBox) {
            case 200:
            case 201:
                break;
            default:
                // Send the chances
                let msg = await embed("LootBox", "This item specified is not a lootbox.", null, null);
                await interaction.editReply({
                    embeds: [msg]
                });
                return;
        }

        const lootBoxOdds = await getLootBox(lootBox);

        const gcd = function (a, b) {
            if (b == 0) {
                return a;
            }
            return gcd(b, a % b);
        };

        let message = `Chances of ${(await convItem(lootBox)).name}:`

        for (let i = 0; i < lootBoxOdds.chance.length; i++) {
            let numGCD = gcd(lootBoxOdds.numericChance[i], lootBoxOdds.totalChance);
            message += `\n- ${lootBoxOdds.qty[i]}x ${(await convItem(lootBoxOdds.ids[i])).name}: ${(lootBoxOdds.chance[i] * 100).toFixed(2)}% (${(await abbrevBalance(lootBoxOdds.numericChance[i] / numGCD)).displayValue} / ${(await (abbrevBalance(lootBoxOdds.totalChance / numGCD))).displayValue})`;
        }


        if (devMode) {
            message += "\n-# " + devMsg;
        }

        // Send the chances
        let msg = await embed("LootBox", message, null, null);
        await interaction.editReply({
            embeds: [msg]
        });
        return;
    }
};