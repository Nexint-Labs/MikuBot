const { Sequelize, DataTypes, Transaction } = require("sequelize");

const db = new Sequelize({
    dialect: "sqlite",
    storage: "moderation.sqlite",
    logging: false
});

const chatRevive = db.define("portableChatRevive", {
    guildId: { type: DataTypes.STRING, primaryKey: true },
    channelId: DataTypes.STRING,
    roleId: DataTypes.STRING,
    cooldownSeconds: DataTypes.INTEGER,
    lastRevivedAt: { type: DataTypes.DOUBLE, defaultValue: 0 }
});

const configureRevive = async function (guildId, channelId, roleId, cooldownSeconds) {
    await chatRevive.sync();
    await db.transaction({ type: Transaction.TYPES.IMMEDIATE }, async transaction => {
        const row = await chatRevive.findByPk(guildId, { transaction });
        if (!channelId) {
            if (row) await row.destroy({ transaction });
        } else if (row) {
            await row.update({ channelId, roleId, cooldownSeconds }, { transaction });
        } else {
            await chatRevive.create({ guildId, channelId, roleId, cooldownSeconds }, { transaction });
        }
    });
};

const claimRevive = async function (guildId, channelId) {
    await chatRevive.sync();
    return await db.transaction({ type: Transaction.TYPES.IMMEDIATE }, async transaction => {
        const row = await chatRevive.findByPk(guildId, { transaction });
        if (!row) {
            return { error: true, desc: "Chat revival is disabled." };
        }
        if (channelId !== row.channelId) {
            return { error: true, desc: "Chat revival is only available in <#" + row.channelId + ">." };
        }
        const now = Math.floor(Date.now() / 1000);
        const nextAvailable = row.lastRevivedAt + row.cooldownSeconds;
        if (now < nextAvailable) {
            return { error: true, desc: "Available again <t:" + nextAvailable + ":R>." };
        }
        await row.update({ lastRevivedAt: now }, { transaction });
        return { error: false, roleId: row.roleId, nextAvailable: now + row.cooldownSeconds };
    });
};

module.exports = { configureRevive, claimRevive };
