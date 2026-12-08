const Sequelize = require('sequelize');
const { optOutChkSingle } = require('./optOut.js');

const analytics = new Sequelize('database', 'user', 'password', {
    host: 'localhost',
    dialect: 'sqlite',
    logging: false,
    // SQLite only
    storage: 'analytics.sqlite',
});

// Databases used.
const usage = analytics.define('commands', {
    type: {
        type: Sequelize.STRING,
    },
    value: {
        type: Sequelize.DOUBLE,
    },
});

const userinfo = analytics.define('userinfo', {
    userId: {
        type: Sequelize.STRING,
    },
    name: {
        type: Sequelize.STRING,
    },
    value: {
        type: Sequelize.DOUBLE,
    },
    registerDate: {
        type: Sequelize.STRING,
    },
    lastUsed: {
        type: Sequelize.STRING,
    },
});

const cmdDate = analytics.define('cmddate', {
    type: {
        type: Sequelize.STRING,
    },
    date: {
        type: Sequelize.STRING,
    },
});

let ready;

const init = async function () {
    if (!ready) {
        ready = analytics.sync().catch(error => {
            ready = null;
            throw error;
        });
    }
    await ready;
};

const withTransaction = async function (execute) {
    await init();
    return await analytics.transaction({
        type: Sequelize.Transaction.TYPES.IMMEDIATE
    }, execute);
};

const queryCommand = async function (transaction) {
    if (!transaction) {
        return await withTransaction(async transaction => {
            return await queryCommand(transaction);
        });
    }
    const [command] = await usage.findOrCreate({
        where: { type: "command" },
        defaults: { value: 0 },
        transaction
    });
    return command;
};

const queryUser = async function (member, transaction) {
    if (!transaction) {
        if (await optOutChkSingle(member)) {
            return null;
        }
        return await withTransaction(async transaction => {
            return await queryUser(member, transaction);
        });
    }

    const now = String(Date.now());
    const [user] = await userinfo.findOrCreate({
        where: { userId: member.id },
        defaults: {
            name: member.username,
            value: 0,
            registerDate: now,
            lastUsed: now
        },
        transaction
    });

    await user.update({ name: member.username, lastUsed: now }, { transaction });
    return user;
};

const addCommandsUsed = async function (member) {
    try {
        if (await optOutChkSingle(member)) {
            return;
        }
        return await withTransaction(async transaction => {
            const command = await queryCommand(transaction);
            const user = await queryUser(member, transaction);

            await command.increment("value", { by: 1, transaction });
            await user.increment("value", { by: 1, transaction });
            await cmdDate.create({ type: "day", date: String(Date.now()) }, { transaction });
            await command.reload({ transaction });

            return command;
        });
    } catch (error) {
        // Analytics must not interrupt a successful command.
        console.error("Failed to record command usage:", error);
    }
};

const queryAllUsers = async function () {
    await init();
    return await userinfo.findAll();
};

const optOutUsageData = async function (interaction) {
    try {
        await init();
        await userinfo.destroy({ where: { userId: interaction.user.id } });
        return true;
    } catch (error) {
        console.error("Failed to remove usage data:", error);
        return false;
    }
};

const queryCmds = async function (type) {
    return await withTransaction(async transaction => {
        const cmds = await cmdDate.findAll({ where: { type }, transaction });
        const cutoff = Date.now() - 86400000;
        let count = 0;

        for (const cmd of cmds) {
            if (cmd.type === "day" && Number(cmd.date) < cutoff) {
                await cmd.destroy({ transaction });
            } else {
                count++;
            }
        }
        return count;
    });
};

module.exports = {
    addCommandsUsed,
    queryCommand,
    queryUser,
    queryAllUsers,
    optOutUsageData,
    queryCmds
};