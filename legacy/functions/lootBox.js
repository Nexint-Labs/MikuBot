
const { expChance, expMaxGain } = require('../plugins/currency/config.js');


// Schema for lootbox 1
const lootbox1 = [
    {
        item: 1, // Miku Leek
        qty: 1,
        chance: 1000000,
    },
    {
        item: 2, // Miku
        qty: 1,
        chance: 1000000,
    },
    {
        item: 3, // Bank Note x1
        qty: 1,
        chance: 500000,
    },
    {
        item: 3, // Bank Note x3
        qty: 3,
        chance: 200000,
    },
    {
        item: 3, // Bank Note x10
        qty: 10,
        chance: 50000,
    },
    {
        item: 5, // Stocks
        qty: 1,
        chance: 1000,
    },
    {
        item: 100, // Miku Figure
        qty: 1,
        chance: 100000,
    },
    {
        item: 101, // Miku Plaque
        qty: 1,
        chance: 10000,
    },
    {
        item: 201, // Lootbox 2
        qty: 3,
        chance: 1000,
    },
    {
        item: 10000, // good luck bro (THE END OF HATSUNE MIKU)
        qty: 1,
        chance: 1,
    },
]
const lootbox2 = [
    {
        item: 1, // Miku Leek
        qty: 100,
        chance: 10000,
    },
    {
        item: 2, // Miku
        qty: 100,
        chance: 10000,
    },
    {
        item: 200, // Lootbox 1
        qty: 3,
        chance: 10000,
    },
    {
        item: 3, // Bank Note x10
        qty: 10,
        chance: 5000,
    },
    {
        item: 101, // Miku Plaque
        qty: 1,
        chance: 10000,
    },
    {
        item: 102, // Miku Medal
        qty: 1,
        chance: 1000,
    },
    {
        item: 103, // Miku Trophu
        qty: 1,
        chance: 100,
    },
    {
        item: 10000, // THE END OF HATSUNE MIKU (super rare) (no ones getting this bro)
        qty: 1,
        chance: 1,
    },
]

/*
Lootbox
Input: array of items and chances
Output: One item
*/
const openLootBox = async function (id, qty) {
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 1000000) {
        throw new Error('Invalid lootbox quantity.');
    }
    id = String(id);
    let schema;
    switch (id) {
        case "200":
            schema = lootbox1;
            break;
        case "201":
            schema = lootbox2;
        default:
            break;
    }

    if (!schema) {
        throw new Error('Unknown lootbox.');
    }

    // tally up all the chances
    let chance = 0;
    for (let i = 0; i < schema.length; i++) {
        chance += schema[i].chance
    }

    // Pick something
    let itemIDs = [];
    let itemQty = [];

    for (let i = 0; i < qty; i++) {
        let rng = Math.floor(Math.random() * chance); // Pick a random number within the confines.
        let choice = 0; // The choice to select
        let tmp = 0; // temp variable tallying everything
        while (tmp <= rng) {
            tmp += schema[choice].chance;
            choice += 1;
        }

        // get the chosen item
        let item = schema[choice - 1];

        // check for overlap
        let overlap = false;
        for (let j = 0; j < itemIDs.length; j++) {
            if (itemIDs[j] == item.item) {
                overlap = true;
                itemQty[j] += item.qty;
                break;
            }
        }
        if (!overlap) {
            itemIDs.push(item.item);
            itemQty.push(item.qty);
        }
    }

    let itemTotal = {
        ids: itemIDs,
        qty: itemQty
    }


    return itemTotal;
}

const getLootBox = async function (id) {
    id = Number(id);
    let schema;
    switch (id) {
        case 200:
            schema = lootbox1;
            break;
        case 201:
            schema = lootbox2;
        default:
            break;
    }

    if (!schema) {
        throw new Error('Unknown lootbox.');
    }

    // tally up all the chances
    let chance = 0;
    for (let i = 0; i < schema.length; i++) {
        chance += schema[i].chance
    }

    let totalChances = [];
    let percentChance = [];
    let items = [];
    let itemQty = [];
    let numericChance = [];
    for (let i = 0; i < schema.length; i++) {
        items.push(schema[i].item);
        itemQty.push(schema[i].qty);
        totalChances.push(schema[i].chance / chance);
        numericChance.push(schema[i].chance);
    }

    let itemTotal = {
        ids: items,
        qty: itemQty,
        chance: totalChances,
        numericChance: numericChance,
        totalChance: chance,
    }

    // TODO: finish this
    return itemTotal
}

module.exports = {
    openLootBox,
    getLootBox
};