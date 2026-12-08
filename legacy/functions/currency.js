const Sequelize = require('sequelize');
const { expChance, expMaxGain, items, jobs } = require('./../plugins/currency/config.js');
const { dmNotify } = require('./notify.js');
const { optOutIntChk } = require('./optOutIntChk.js');
const { devMode, devMultiplier, prodMultiplier } = require('../config.js');

const currency = new Sequelize('database', 'user', 'password', {
    host: 'localhost',
    dialect: 'sqlite',
    logging: false,
    // SQLite only
    storage: 'currency.sqlite',
});

const balance = currency.define('balance', {
    userId: {
        type: Sequelize.STRING,
    },
    name: {
        type: Sequelize.STRING,
    },
    value: {
        type: Sequelize.DOUBLE,
    },
    multiplier: {
        type: Sequelize.DOUBLE,
    },
});

const bank = currency.define('bank', {
    userId: {
        type: Sequelize.STRING,
    },
    name: {
        type: Sequelize.STRING,
    },
    value: {
        type: Sequelize.DOUBLE,
    },
    maxValue: {
        type: Sequelize.DOUBLE,
    }
});

const work = currency.define('work', {
    userId: {
        type: Sequelize.STRING,
    },
    name: {
        type: Sequelize.STRING,
    },
    jobId: {
        type: Sequelize.INTEGER,
    },
    wage: {
        type: Sequelize.DOUBLE,
    },
    lastWorked: {
        type: Sequelize.DOUBLE,
    },
    workCount: {
        type: Sequelize.INTEGER,
    }
});

const miscinfo = currency.define('miscinfo', {
    userId: {
        type: Sequelize.STRING,
    },
    name: {
        type: Sequelize.STRING,
    },
    exp: {
        type: Sequelize.DOUBLE,
    },
    level: {
        type: Sequelize.DOUBLE,
    },
    nextLevel: {
        type: Sequelize.DOUBLE,
    },
    lastRobbed: {
        type: Sequelize.STRING,
    },
    robbable: {
        type: Sequelize.BOOLEAN,
    },
});

const itemsdb = currency.define('items', {
    userId: {
        type: Sequelize.STRING,
    },
    name: {
        type: Sequelize.STRING,
    },
    value: {
        type: Sequelize.DOUBLE,
    },
});

const multi = currency.define('multi', {
    userId: {
        type: Sequelize.STRING,
    },
    name: {
        type: Sequelize.STRING,
    },
    value: {
        type: Sequelize.DOUBLE,
    },
    multi: {
        type: Sequelize.DOUBLE,
    },
    expire: {
        type: Sequelize.DOUBLE,
    },
});

let currencyReady;

const initCurrency = async function () {
    if (!currencyReady) {
        currencyReady = currency.sync().catch(error => {
            currencyReady = null;
            throw error;
        });
    }
    await currencyReady;
};

// All new economy writes use the same local SQLite transaction.
const withTransaction = async function (execute) {
    await initCurrency();
    return await currency.transaction({
        type: Sequelize.Transaction.TYPES.IMMEDIATE
    }, execute);
};

const queryBalances = async function () {
    await balance.sync();
    let balanceUsers = await balance.findAll();
    return balanceUsers;
}

const queryBanks = async function () {
    await bank.sync();
    let bankUsers = await bank.findAll();
    return bankUsers;
}

const queryMulti = async function (guildMember, name, multiplier, findName, expire) {

    await multi.sync();
    let multiUser;
    if (findName === undefined) {
        multiUser = await multi.findAll({
            where: {
                userId: guildMember.id,
            }
        })
    } else {
        multiUser = await multi.findOne({
            where: {
                userId: guildMember.id,
                name: findName
            }
        })
    }
    if (multiUser === null) {
        await multi.create({
            userId: guildMember.id,
            value: 0,
            name: name,
            multi: multiplier, // use the default multiplier when at null for compatibility, can be modified per person
            expire: expire
        })
        multiUser = await multi.findOne({
            where: {
                userId: guildMember.id, name: findName
            }
        })
    }
    if (findName !== undefined) {
        multiUser.multi = multiplier;
        await multiUser.save();
    }
    return multiUser
}

const updateMulti = async function (guildMember, transaction) {
    if (!transaction) {
        return await withTransaction(async transaction => {
            await balanceCheck(guildMember, transaction);
            return await updateMulti(guildMember, transaction);
        });
    }

    const where = { userId: guildMember.id };
    const user = await balance.findOne({ where, transaction });
    const rows = await multi.findAll({ where, transaction });
    let hasManual = false;
    let multiplier = 1;

    // Preserve the previous global multiplier on accounts with no effect records.
    // Once initialized, the permanent manual row prevents expired boosts being restored.
    for (const row of rows) {
        if (row.name === "manual") {
            hasManual = true;
        }
        if (row.expire != null && row.expire <= Date.now()) {
            await row.destroy({ transaction });
        } else if (row.value > 0 && Number.isFinite(row.multi) && row.multi > 0) {
            multiplier *= row.multi;
        }
    }

    if (!hasManual) {
        let base = 1;
        if (rows.length === 0 && Number.isFinite(user?.multiplier) && user.multiplier > 0) {
            base = user.multiplier;
        }
        await multi.create({
            userId: guildMember.id,
            name: "manual",
            value: 1,
            multi: base,
            expire: null
        }, { transaction });
        multiplier *= base;
    }

    if (!Number.isFinite(multiplier)) {
        throw new Error("Invalid multiplier");
    }
    if (user) {
        await user.update({ multiplier }, { transaction });
    }
    return multiplier;
};

const setManualMultiplier = async function (guildMember, amount) {
    if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Multiplier must be positive and finite.");
    }
    return await withTransaction(async transaction => {
        await balanceCheck(guildMember, transaction);
        const where = { userId: guildMember.id, name: "manual" };
        const row = await multi.findOne({ where, transaction });
        if (row) {
            await row.update({ value: 1, multi: amount, expire: null }, { transaction });
        } else {
            await multi.create({
                userId: guildMember.id,
                name: "manual",
                value: 1,
                multi: amount,
                expire: null
            }, { transaction });
        }
        return await updateMulti(guildMember, transaction);
    });
};

const consumeItem = async function (guildMember, id, qty, rewards) {
    const item = await convItem(id);
    if (!item?.effects?.consumable || !Number.isSafeInteger(qty) || qty < 1) {
        throw new Error("Invalid item or quantity");
    }
    if ((item.id === 200 || item.id === 201) && qty > 1000000) {
        throw new Error("Maximum 1 million lootboxes.");
    }

    await balanceCheck(guildMember);
    if (item.id === 3) {
        await bankCheck(guildMember);
    }

    return await withTransaction(async transaction => {
        const where = { userId: guildMember.id, name: String(item.id) };
        const row = await itemsdb.findOne({ where, transaction });
        if (!row || row.value < qty) {
            return null;
        }

        let message = "";
        await row.decrement("value", { by: qty, transaction });
        const effect = item.effects.multiplier;

        if (effect) {
            // Initialize the user's permanent multiplier before adding a timed boost.
            await updateMulti(guildMember, transaction);
            const boostWhere = { userId: guildMember.id, name: effect.name };
            const boost = await multi.findOne({ where: boostWhere, transaction });
            const now = Date.now();

            let expire = now + effect.duration * qty;
            if (boost && boost.expire > now) {
                expire = boost.expire + effect.duration * qty;
            }

            if (!Number.isSafeInteger(expire) || !Number.isFinite(effect.value) || effect.value <= 0) {
                throw new Error("Invalid multiplier effect or expiry.");
            }

            if (boost) {
                await boost.update({ value: 1, multi: effect.value, expire }, { transaction });
            } else {
                await multi.create({
                    userId: guildMember.id,
                    name: effect.name,
                    value: 1,
                    multi: effect.value,
                    expire
                }, { transaction });
            }

            const total = await updateMulti(guildMember, transaction);
            message = `Multiplier: ${total.toFixed(4)}x. ${effect.name} expires <t:${Math.floor(expire / 1000)}:R>.`;

        } else if (item.id === 3) {
            const account = await bank.findOne({ where: { userId: guildMember.id }, transaction });
            const gain = Math.round(500000 * (0.9 + Math.random() / 5) * qty);
            if (!Number.isFinite(account.maxValue + gain)) {
                throw new Error("Bank capacity overflow");
            }
            await account.increment("maxValue", { by: gain, transaction });
            message = "Bank capacity increased by " + gain.toLocaleString() + ".";

        } else if (item.id === 200 || item.id === 201) {
            // Roll only after checking the inventory, inside the transaction.
            if (!rewards) {
                rewards = await require("./lootBox.js").openLootBox(String(item.id), qty);
            }
            for (let i = 0; i < rewards.ids.length; i++) {
                const reward = await convItem(rewards.ids[i]);
                const amount = rewards.qty[i];
                if (!reward || !Number.isSafeInteger(amount) || amount < 1) {
                    throw new Error("Invalid lootbox reward");
                }

                const [entry] = await itemsdb.findOrCreate({
                    where: { userId: guildMember.id, name: String(reward.id) },
                    defaults: { value: 0 },
                    transaction
                });
                if (!Number.isFinite(entry.value + amount)) {
                    throw new Error("Inventory overflow.");
                }
                await entry.increment("value", { by: amount, transaction });
                message += reward.name + ": " + amount.toLocaleString() + "\n";
            }

        } else {
            throw new Error("Unsupported consumable.");
        }

        await row.reload({ transaction });
        return { message, remaining: row.value };
    });
};

/*
convItem function
Input: ID of item
Output: item properties
*/
const convItem = async function (id) {
    let exists = false;
    let item = 0;
    for (let i = 0; i < items.length; i++) {
        if (items[i].id == id) {
            exists = true;
            item = i;
            break;
        }
    }
    if (exists) {
        return items[item];
    }
    return undefined;
}

/*
buyItem function
Input: ID of item, guildMember
Output: balance function of user if user has enough money, false if user does not have enough money, and undefined if item doesnt exist.
*/
const buyItem = async function (id, guildMember, qty) {
    const item = await convItem(id);
    if (!item || !item.available) {
        return undefined;
    }

    const cost = item.value * qty;
    if (!Number.isSafeInteger(qty) || qty < 1 || !Number.isFinite(cost) || cost < 0) {
        return undefined;
    }

    await balanceCheck(guildMember);
    return await withTransaction(async transaction => {
        const user = await balance.findOne({
            where: { userId: guildMember.id },
            transaction
        });

        if (user.value < cost) {
            return false;
        }

        const [itemUser] = await itemsdb.findOrCreate({
            where: { userId: guildMember.id, name: String(item.id) },
            defaults: { value: 0 },
            transaction
        });

        if (!Number.isFinite(itemUser.value + qty)) {
            throw new Error("Inventory overflow.");
        }

        await user.decrement("value", { by: cost, transaction });
        await itemUser.increment("value", { by: qty, transaction });
        await user.reload({ transaction });
        await itemUser.reload({ transaction });
        return { user, itemUser };
    });
};

/*
queryItem function
Input: ID of item, guildMember
Output: depending if guildMember / ID was specified:
true / false depending on items existance guildMember is undefined
*/
const queryItem = async function (id, guildMember) {

    // make sure id is defined
    if (id === undefined) {
        await itemsdb.sync();
        let itemUser = await itemsdb.findAll({
            where: {
                userId: guildMember.id
            },
            order: [
                ['name', 'ASC'],
            ],
        })
        return itemUser
    }

    // check if item exists
    let exists = false;
    let item = 0;
    for (let i = 0; i < items.length; i++) {
        if (items[i].id == id) {
            exists = true;
            item = i;
            break;
        }
    }
    if (guildMember === undefined) {
        return {
            exists,
            item,
        };
    }
    if (exists) {
        await itemsdb.sync();
        let itemUser = await itemsdb.findOne({
            where: {
                userId: guildMember.id,
                name: id
            }
        })
        if (itemUser === null) {
            await itemsdb.create({
                userId: guildMember.id,
                name: id,
                value: 0,
            })
            itemUser = await itemsdb.findOne({
                where: {
                    userId: guildMember.id,
                    name: id
                }
            })
        }
        return itemUser
    }
    return undefined;

}

/*
queryItemName function
Input: Name of item, guildMember
Output: depending if guildMember / ID was specified:
true / false depending on items existance guildMember is undefined
*/
const queryItemName = async function (name, guildMember) {

    // check if item exists
    let exists = false;
    let item = 0;
    for (let i = 0; i < items.length; i++) {
        if (items[i].name.toLowerCase() == name.toLowerCase()) {
            exists = true;
            item = i;
            break;
        }
    }
    if (guildMember === undefined) {
        return {
            exists,
            item,
        };
    }
    if (exists) {
        await itemsdb.sync();
        let itemUser = await itemsdb.findOne({
            where: {
                userId: guildMember.id,
                name: items[item].id
            }
        })
        if (itemUser === null) {
            await itemsdb.create({
                userId: guildMember.id,
                name: items[item].id,
                value: 0,
            })
            itemUser = await itemsdb.findOne({
                where: {
                    userId: guildMember.id,
                    name: items[item].id
                }
            })
        }
        return itemUser
    }
    return undefined;

}

const balanceCheck = async function (guildMember, transaction) {
    if (!transaction) {
        return await withTransaction(async transaction => {
            return await balanceCheck(guildMember, transaction);
        });
    }

    const [row] = await balance.findOrCreate({
        where: { userId: guildMember.id },
        defaults: { name: guildMember.username, value: 0, multiplier: 1 },
        transaction
    });
    return row;
}

const bankCheck = async function (guildMember, transaction) {
    if (!transaction) {
        return await withTransaction(async transaction => {
            return await bankCheck(guildMember, transaction);
        });
    }

    const [row] = await bank.findOrCreate({
        where: { userId: guildMember.id },
        defaults: { name: guildMember.username, value: 0, maxValue: 1000000 },
        transaction
    });
    return row;
}

const miscCheck = async function (guildMember, transaction) {
    if (!transaction) {
        return await withTransaction(async transaction => {
            return await miscCheck(guildMember, transaction);
        });
    }

    const [row] = await miscinfo.findOrCreate({
        where: { userId: guildMember.id },
        defaults: { name: guildMember.username, exp: 0, level: 1, nextLevel: 5, lastRobbed: 0, robbable: true },
        transaction
    });
    return row;
}

const workCheck = async function (guildMember, transaction) {
    if (!transaction) {
        return await withTransaction(async transaction => {
            return await workCheck(guildMember, transaction);
        });
    }

    const [row] = await work.findOrCreate({
        where: { userId: guildMember.id },
        defaults: { name: guildMember.username, jobId: -1, wage: 0, lastWorked: 0, workCount: 0 },
        transaction
    });
    return row;
}

const workForCoins = async function (guildMember) {
    return await withTransaction(async transaction => {
        const workUser = await workCheck(guildMember, transaction);
        const job = jobs[workUser.jobId];

        if (!job) {
            return { error: "no-job" };
        }

        const now = Math.floor(Date.now() / 1000);
        if (now - Number(workUser.lastWorked) >= job.maxDays * 86400) {
            await workUser.update({
                jobId: -1,
                lastWorked: 0,
                wage: 0,
                workCount: 0
            }, { transaction });
            return { error: "expired" };
        }

        const balanceUser = await balanceCheck(guildMember, transaction);
        const multiplier = await updateMulti(guildMember, transaction);
        let addedCoins = workUser.wage * (0.8 + Math.random() * 0.4);
        if (devMode) {
            addedCoins *= devMultiplier;
        } else {
            addedCoins *= prodMultiplier;
        }
        addedCoins = Math.max(-balanceUser.value, Math.round(addedCoins * multiplier));

        const oldWage = workUser.wage;
        let newWage = oldWage;
        const workCount = workUser.workCount + 1;
        if (workCount % job.promo === 0) {
            newWage = Math.ceil(oldWage + job.promoAmount * (0.8 + Math.random() * 0.4));
            // Keep the dev-only Money Printer unrestricted.
            if (newWage >= 25000000 && job.name !== "Money Printer (Dev Mode)") {
                newWage = Math.ceil(oldWage + job.promoAmount * (0.005 + Math.random() * 0.01));
            }
        }

        if (!Number.isFinite(newWage) || !Number.isFinite(balanceUser.value + addedCoins)) {
            throw new Error("Economy value overflow.");
        }

        await balanceUser.update({ value: balanceUser.value + addedCoins }, { transaction });
        await workUser.update({ wage: newWage, workCount, lastWorked: now }, { transaction });
        return { balanceUser, workUser, addedCoins, raise: newWage - oldWage };
    });
};

const begForCoins = async function (guildMember, amount) {
    return await withTransaction(async transaction => {
        const balanceUser = await balanceCheck(guildMember, transaction);
        const multiplier = await updateMulti(guildMember, transaction);
        let addedCoins = amount * multiplier;
        if (devMode) {
            addedCoins *= devMultiplier;
        } else {
            addedCoins *= prodMultiplier;
        }
        addedCoins = Math.round(addedCoins);
        if (!Number.isFinite(addedCoins) || !Number.isFinite(balanceUser.value + addedCoins)) {
            throw new Error("Economy value overflow.");
        }
        await balanceUser.increment("value", { by: addedCoins, transaction });
        await balanceUser.reload({ transaction });
        return { balanceUser, addedCoins };
    });
};

const expGain = async function (guildMember) {
    if (await optOutIntChk(guildMember) === -1 || Math.random() <= expChance) {
        return 0;
    }

    const level = await withTransaction(async transaction => {
        const user = await miscCheck(guildMember, transaction);
        user.exp += Math.floor(Math.random() * expMaxGain) + 1;

        if (user.exp >= user.nextLevel) {
            user.exp = 0;
            user.level += 1;
            user.nextLevel = Math.floor(user.nextLevel * 1.09051) + 1;

            const bankUser = await bankCheck(guildMember, transaction);
            const maxValue = bankUser.maxValue * 1.1;
            if (!Number.isFinite(maxValue)) {
                throw new Error("Bank capacity overflow.");
            }
            await bankUser.update({ maxValue }, { transaction });
            await user.save({ transaction });
            return user.level;
        }

        await user.save({ transaction });
        return 0;
    });

    if (level > 0) {
        try {
            await dmNotify(guildMember, `You gained an additional level!\nYou are now level ${level}.`, null, null);
        } catch (error) {
            console.error("Level notification failed:", error.message);
        }
    }
    return level;
};

// Resolve a transfer amount using the legacy coins / zeros / all options.
const transferAmount = function (coins, zeros, all, available) {
    if (all) {
        return available;
    }
    if (!Number.isSafeInteger(coins) || coins <= 0) {
        return null;
    }
    if (zeros === null || zeros === undefined) {
        zeros = 0;
    }
    if (!Number.isSafeInteger(zeros) || zeros < 0 || zeros > 308) {
        return null;
    }
    const amount = coins * Math.pow(10, zeros);
    if (!Number.isFinite(amount) || amount <= 0) {
        return null;
    }
    return amount;
};

const moveBankBalance = async function (user, direction, coins, zeros, all) {
    if (await optOutIntChk(user) === -1) {
        return { error: "You are opted out. Balance commands will not work." };
    }
    return await withTransaction(async transaction => {
        const userBalance = await balanceCheck(user, transaction);
        const bankBalance = await bankCheck(user, transaction);
        let source = userBalance;
        let destination = bankBalance;

        if (direction === "withdraw") {
            source = bankBalance;
            destination = userBalance;
        } else if (direction !== "deposit") {
            throw new Error("Invalid bank operation.");
        }

        let transfer = transferAmount(coins, zeros, all, source.value);
        if (!Number.isFinite(transfer) || transfer <= 0) {
            return { error: "Please enter a positive amount of coins." };
        }
        if (transfer > source.value) {
            return { error: "You have insufficient funds to perform this action." };
        }
        if (direction === "deposit") {
            transfer = Math.min(transfer, Math.max(0, bankBalance.maxValue - bankBalance.value));
        }
        if (transfer <= 0) {
            return { error: "Your bank has no available capacity." };
        }
        if (!Number.isFinite(destination.value + transfer)) {
            return { error: "The resulting balance is too large." };
        }

        await source.update({ value: source.value - transfer }, { transaction });
        await destination.update({ value: destination.value + transfer }, { transaction });

        return { userBalance, bankBalance, transfer };
    });
};

const payUser = async function (sender, recipient, amount) {
    if (sender.id === recipient.id || !Number.isFinite(amount) || amount <= 0) {
        return { error: "Invalid payment." };
    }
    if (await optOutIntChk(sender) === -1 || await optOutIntChk(recipient) === -1) {
        return { error: "One of you has opted out. Balance commands will not work." };
    }
    return await withTransaction(async transaction => {
        const senderBalance = await balanceCheck(sender, transaction);
        const recipientBalance = await balanceCheck(recipient, transaction);
        if (senderBalance.value < amount) {
            return { error: "You no longer have enough coins to make this payment." };
        }
        if (!Number.isFinite(recipientBalance.value + amount)) {
            return { error: "The recipient's resulting balance is too large." };
        }
        await senderBalance.update({ value: senderBalance.value - amount }, { transaction });
        await recipientBalance.update({ value: recipientBalance.value + amount }, { transaction });
        return { senderBalance, recipientBalance };
    });
};

const transferItems = async function (sender, recipient, id, qty) {
    const item = await convItem(id);
    if (!item || sender.id === recipient.id || !Number.isSafeInteger(qty) || qty < 1) {
        return { error: "Invalid item transfer." };
    }
    if (await optOutIntChk(sender) === -1 || await optOutIntChk(recipient) === -1) {
        return { error: "One of you has opted out." };
    }
    return await withTransaction(async transaction => {
        const name = String(item.id);
        const source = await itemsdb.findOne({
            where: { userId: sender.id, name },
            transaction
        });
        if (!source || source.value < qty) {
            return { error: "You no longer have enough of this item." };
        }
        const [destination] = await itemsdb.findOrCreate({
            where: { userId: recipient.id, name },
            defaults: { value: 0 },
            transaction
        });
        if (!Number.isFinite(destination.value + qty)) {
            return { error: "The recipient's inventory is too large." };
        }
        await source.update({ value: source.value - qty }, { transaction });
        await destination.update({ value: destination.value + qty }, { transaction });
        return { source, destination };
    });
};

// Commit a game result against the current balance, not the pre-animation snapshot.
const settleGame = async function (user, stake, change) {
    if (!Number.isFinite(stake) || stake < 0 || !Number.isFinite(change) || change < -stake) {
        return { error: "Invalid game amount." };
    }
    if (await optOutIntChk(user) === -1) {
        return { error: "You have opted out of the economy." };
    }
    return await withTransaction(async transaction => {
        const account = await balanceCheck(user, transaction);
        if (account.value < stake) {
            return { error: "You have insufficient funds to perform this action." };
        }
        const value = account.value + change;
        if (!Number.isFinite(value) || value < 0) {
            return { error: "Invalid resulting balance." };
        }
        await account.update({ value }, { transaction });
        return { account };
    });
};

const robUser = async function (sender, target, cost, protectFailedAttempt) {
    if (sender.id === target.id || target.bot || !Number.isFinite(cost) || cost < 0) {
        return { error: "Invalid target or robbery cost." };
    }
    if (await optOutIntChk(sender) === -1 || await optOutIntChk(target) === -1) {
        return { error: "One of you has opted out." };
    }

    return await withTransaction(async transaction => {
        const balanceUser = await balanceCheck(sender, transaction);
        const balanceRobbed = await balanceCheck(target, transaction);
        const miscSender = await miscCheck(sender, transaction);
        const miscRobbed = await miscCheck(target, transaction);

        if (!miscSender.robbable || !miscRobbed.robbable) {
            return { error: "One of you has opted out from being robbed." };
        }
        if (balanceRobbed.value <= 0) {
            return { error: "You can't steal from anyone who has 0 coins." };
        }
        const now = Math.floor(Date.now() / 1000);
        const nextSteal = Number(miscRobbed.lastRobbed) + 86400;
        if (now < nextSteal) {
            return { error: "This user has already been stolen from in the past day. You may rob them again <t:" + nextSteal + ":R>." };
        }
        if (balanceUser.value < cost) {
            return { error: "You have insufficient funds to perform this action." };
        }

        const rng = Math.random();
        let addedCoins = 0;
        let senderValue = balanceUser.value;
        let targetValue = balanceRobbed.value;

        if (rng < 0.5) {
            senderValue -= cost;
            targetValue += cost;
        } else if (rng < 0.9) {
            addedCoins = Math.floor(targetValue / (4 + Math.random() * 6));
            senderValue += addedCoins;
            targetValue -= addedCoins;
        } else {
            addedCoins = targetValue;
            senderValue += addedCoins;
            targetValue = 0;
        }

        if (!Number.isFinite(senderValue) || !Number.isFinite(targetValue)) {
            return { error: "The resulting balance is too large." };
        }

        await balanceUser.update({ value: senderValue }, { transaction });
        await balanceRobbed.update({ value: targetValue }, { transaction });
        if (rng >= 0.5 || protectFailedAttempt) {
            await miscRobbed.update({ lastRobbed: now }, { transaction });
        }
        return { balanceUser, balanceRobbed, addedCoins, rng };
    });
};

const reset = async function () {
    await withTransaction(async transaction => {
        for (const model of [balance, bank, miscinfo, work, itemsdb, multi]) {
            await model.destroy({ where: {}, transaction });
        }
    });
}

const resetBalances = async function () {
    await balance.destroy({
        truncate: true, // Empties the entire 'User' table
    });
    await bank.destroy({
        truncate: true, // Empties the entire 'User' table
    });
}

/*
optOutCurrency function
Input: interaction
Output: true/false depending if opt out worked
*/
const optOutCurrency = async function (interaction) {
    try {
        const userId = interaction.user.id;
        await withTransaction(async transaction => {
            for (const model of [balance, bank, miscinfo, work, itemsdb, multi]) {
                await model.destroy({ where: { userId }, transaction });
            }
        });
        return true;
    } catch (error) {
        console.error("Failed to remove currency data:", error);
        return false;
    }
};

const convNameToID = async function (name) {
    await balance.sync();
    let balanceUser = await balance.findOne({
        where: {
            name: name
        }
    })
    if (balanceUser === null) {
        return null;
    } else {
        return balanceUser.userId
    }

}

module.exports = {
    balanceCheck,
    bankCheck,
    miscCheck,
    workCheck,
    expGain,
    initCurrency,
    workForCoins,
    transferAmount,
    moveBankBalance,
    payUser,
    transferItems,
    settleGame,
    robUser,
    begForCoins,
    reset,
    buyItem,
    queryItem,
    convItem,
    queryItemName,
    queryMulti,
    updateMulti,
    setManualMultiplier,
    consumeItem,
    optOutCurrency,
    queryBalances,
    queryBanks,
    convNameToID,
    resetBalances,
};