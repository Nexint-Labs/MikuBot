const Sequelize = require('sequelize');
const { expChance, expMaxGain, items } = require('./../plugins/currency/config.js');
const { dmNotify } = require('./notify.js');
const { optOutChkSingle } = require('./optOut.js');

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
        await multi.sync();
        await balanceCheck(guildMember);
        return await currency.transaction({ type: Sequelize.Transaction.TYPES.IMMEDIATE }, async transaction => {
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
    await multi.sync();
    await balanceCheck(guildMember);
    return await currency.transaction({ type: Sequelize.Transaction.TYPES.IMMEDIATE }, async transaction => {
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
    if (!item || !item.effects.consumable || !Number.isSafeInteger(qty) || qty < 1 || ((item.id === 200 || item.id === 201) && qty > 1000000)) throw new Error("Invalid item or quantity");
    await balanceCheck(guildMember);
    if (item.id === 3) await bankCheck(guildMember);
    return currency.transaction({type: Sequelize.Transaction.TYPES.IMMEDIATE}, async transaction => {
        const where = {userId: guildMember.id, name: String(id)};
        const row = await itemsdb.findOne({where, transaction});
        if (!row || row.value < qty) return null;
        await row.decrement("value", {by: qty, transaction});
        let message = "";
        const effect = item.effects.multiplier;
        if (effect) {
            await updateMulti(guildMember, transaction);
            let boost = await multi.findOne({where: {userId: guildMember.id, name: effect.name}, transaction});
            const now = Date.now();
            let expire = now + effect.duration * qty;
            if (boost && boost.expire > now) expire = boost.expire + effect.duration * qty;
            if (!Number.isSafeInteger(expire)) throw new Error("Invalid expiry");
            if (boost) await boost.update({value: 1, multi: effect.value, expire}, {transaction});
            else await multi.create({userId: guildMember.id, name: effect.name, value: 1, multi: effect.value, expire}, {transaction});
            const total = await updateMulti(guildMember, transaction);
            message = "Multiplier: " + total.toFixed(4) + "x. " + effect.name + " expires <t:" + Math.floor(expire / 1000) + ":R>.";
        } else if (item.id === 3) {
            const account = await bank.findOne({where: {userId: guildMember.id}, transaction});
            const gain = Math.round(500000 * (0.9 + Math.random() / 5) * qty);
            if (!Number.isFinite(account.maxValue + gain)) throw new Error("Bank capacity overflow");
            await account.increment("maxValue", {by: gain, transaction});
            message = "Bank capacity increased by " + gain.toLocaleString() + ".";
        } else if (item.id === 200 || item.id === 201) {
            if (!rewards) throw new Error("Missing lootbox rewards");
            for (let i = 0; i < rewards.ids.length; i++) {
                const reward = await convItem(rewards.ids[i]);
                if (!reward) throw new Error("Unknown reward");
                const [entry] = await itemsdb.findOrCreate({where: {userId: guildMember.id, name: String(reward.id)}, defaults: {value: 0}, transaction});
                await entry.increment("value", {by: rewards.qty[i], transaction});
                message += reward.name + ": " + rewards.qty[i].toLocaleString() + "\n";
            }
        }
        await row.reload({transaction});
        return {message, remaining: row.value};
    });
}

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
    if (!item || !item.available) return undefined;
    const cost = item.value * qty;
    if (!Number.isSafeInteger(qty) || qty < 1 || !Number.isFinite(cost) || cost < 0) return undefined;
    await balanceCheck(guildMember);
    return currency.transaction({type: Sequelize.Transaction.TYPES.IMMEDIATE}, async transaction => {
        const user = await balance.findOne({where: {userId: guildMember.id}, transaction});
        if (user.value < cost) return false;
        const [itemUser] = await itemsdb.findOrCreate({where: {userId: guildMember.id, name: String(id)}, defaults: {value: 0}, transaction});
        await user.decrement("value", {by: cost, transaction});
        await itemUser.increment("value", {by: qty, transaction});
        await user.reload({transaction});
        await itemUser.reload({transaction});
        return {user, itemUser};
    });
}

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

const balanceCheck = async function (guildMember) {
    await balance.sync();
    let [balanceUser, created] = await balance.findOrCreate({
        where: {
            userId: guildMember.id
        },
        defaults: {
            value: 0,
            name: guildMember.username,
            multiplier: 1,
        }
    })
    if (created) {
        return balanceUser;
    }
    let save = false;
    if (balanceUser.value < 0) {
        balanceUser.value = 0;
        save = true;
    }
    if (balanceUser.name != guildMember.username) {
        balanceUser.name = guildMember.username;
        save = true;
    }
    if(Number.isNaN(balanceUser.value)){
        balanceUser.value = 0;
        save = true;
    }
    if (save) {
        await balanceUser.save();
    }
    return balanceUser;
}

const bankCheck = async function (guildMember) {
    await bank.sync();
    let [bankUser, created] = await bank.findOrCreate({
        where: {
            userId: guildMember.id
        },
        defaults: {
            value: 0,
            name: guildMember.username,
            maxValue: 1000000,
        }
    })
    if (created) {
        return bankUser;
    }
    let save = false;
    if (bankUser.value < 0) {
        bankUser.value = 0;
        save = true;
    }
    if (bankUser.name != guildMember.username) {
        bankUser.name = guildMember.username;
        save = true;
    }
    if(Number.isNaN(bankUser.value)){
        bankUser.value = 0;
        save = true;
    }
    if (save) {
        await bankUser.save();
    }
    return bankUser
}

const miscCheck = async function (guildMember) {
    await miscinfo.sync();
    let miscInfo = await miscinfo.findOne({
        where: {
            userId: guildMember.id
        }
    })
    if (miscInfo === null) {

        await miscinfo.create({
            userId: guildMember.id,
            name: guildMember.username,
            exp: 0,
            level: 1,
            nextLevel: 5,
            lastRobbed: 0,
            robbable: true,
        })
        miscInfo = await miscinfo.findOne({
            where: {
                userId: guildMember.id
            }
        })
    }
    let save = false;
    if (miscInfo.name != guildMember.username) {
        miscInfo.name = guildMember.username;
        save = true;
    }
    if (save) {
        await miscInfo.save();
    }
    return miscInfo
}

const workCheck = async function (guildMember) {
    await work.sync();
    let workInfo = await work.findOne({
        where: {
            userId: guildMember.id
        }
    })
    if (workInfo === null) {

        await work.create({
            userId: guildMember.id,
            name: guildMember.username,
            jobId: -1,
            wage: 0,
            lastWorked: 0,
            workCount: 0
        })
        workInfo = await work.findOne({
            where: {
                userId: guildMember.id
            }
        })
    }
    let save = false;
    if (workInfo.name != guildMember.username) {
        workInfo.name = guildMember.username;
        save = true;
    }
    if (save) {
        await workInfo.save();
    }
    return workInfo
}

const expGain = async function (guildMember) {
    let user = await miscCheck(guildMember);
    if (!(await optOutChkSingle(guildMember))) {
        if (Math.random() > expChance) {
            user.exp += (Math.floor(Math.random() * expMaxGain) + 1);
            if (user.exp >= user.nextLevel) {
                user.exp = 0;
                user.level += 1;
                user.nextLevel = Math.floor(user.nextLevel * 1.09051) + 1;
                let bankUser = await bankCheck(guildMember);
                bankUser.maxValue *= 1.1;
                await bankUser.save();
                await user.save();
                let result = await dmNotify(guildMember, `You gained an additional level!\nYou are now level ${user.level}.`, null, null);
                if (result !== 0 && result.rawError.message != "Cannot send messages to this user") {
                    console.log(result);
                }
                return user.level;
            }
            await user.save();
        }
    }
    return 0;
}

const reset = async function () {
    await currency.truncate();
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

        // sync currency
        await currency.sync();
        await balance.sync();
        await bank.sync();
        await miscinfo.sync();
        await work.sync();
        await itemsdb.sync();
        await multi.sync();

        // destroy currency
        await balance.destroy({ where: { userId: interaction.user.id } })
        await bank.destroy({ where: { userId: interaction.user.id } })
        await miscinfo.destroy({ where: { userId: interaction.user.id } })
        await work.destroy({ where: { userId: interaction.user.id } })
        await itemsdb.destroy({ where: { userId: interaction.user.id } })
        await multi.destroy({ where: { userId: interaction.user.id } })

        return true;
    } catch (error) {
        console.log("[" + DateFormatter.format(Date.now()) + `] [ERROR] An error has occured while trying to opt out ${interaction.user}.`);
        console.log("[" + DateFormatter.format(Date.now()) + `] [ERROR] Full stack trace:`);
        console.log(error);
        return false;
    }
}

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