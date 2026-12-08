const { Sequelize, DataTypes, Op, Transaction } = require("sequelize");
const { optOutIntChk } = require("./optOutIntChk.js");

const db = new Sequelize({
    dialect: "sqlite",
    storage: "marriage.sqlite",
    logging: false
});

const Proposals = db.define("proposal", {
    proposeId: { type: DataTypes.STRING, primaryKey: true },
    receiveId: { type: DataTypes.STRING, allowNull: false },
    expiresAt: { type: DataTypes.DOUBLE, allowNull: false }
});

const Members = db.define("marriageMember", {
    userId: { type: DataTypes.STRING, primaryKey: true },
    partnerId: { type: DataTypes.STRING, allowNull: false },
    date: { type: DataTypes.DOUBLE, allowNull: false }
});

let ready;
const init = async function () {
    if (!ready) {
        ready = db.sync().catch(error => {
            ready = null;
            throw error;
        });
    }
    await ready;
};

const removeProposals = async function (ids, transaction) {
    await Proposals.destroy({
        where: {
            [Op.or]: [
                { proposeId: { [Op.in]: ids } },
                { receiveId: { [Op.in]: ids } }
            ]
        },
        transaction
    });
};

const propose = async function (user, target, acceptOnly = false) {
    if (user.id === target.id || target.bot) {
        return { error: true, desc: "You cannot marry yourself or a bot." };
    }
    await init();
    return await db.transaction({ type: Transaction.TYPES.IMMEDIATE }, async transaction => {
        if (await optOutIntChk(user) === -1 || await optOutIntChk(target) === -1) {
            return { error: true, desc: "One of you has opted out of data collection." };
        }
        const existing = await Members.findOne({
            where: { userId: { [Op.in]: [user.id, target.id] } },
            transaction
        });
        if (existing) {
            return { error: true, desc: "One of you is already married." };
        }

        const now = Date.now();
        const reverse = await Proposals.findOne({
            where: { proposeId: target.id, receiveId: user.id, expiresAt: { [Op.gt]: now } },
            transaction
        });
        if (reverse) {
            await Members.bulkCreate([
                { userId: user.id, partnerId: target.id, date: now },
                { userId: target.id, partnerId: user.id, date: now }
            ], { transaction });
            await removeProposals([user.id, target.id], transaction);
            return { error: false, married: true, desc: "You are now married to <@" + target.id + ">!" };
        }
        if (acceptOnly) {
            return { error: true, desc: "No active proposal from that user." };
        }
        const current = await Proposals.findByPk(user.id, { transaction });
        if (current && current.receiveId === target.id && current.expiresAt > now) {
            return { error: false, married: false, existing: true, desc: "You have already proposed to this user." };
        }
        const expiresAt = now + 86400000;
        await Proposals.upsert({ proposeId: user.id, receiveId: target.id, expiresAt }, { transaction });
        return { error: false, married: false, desc: "Proposed to <@" + target.id + ">! Expires <t:" + Math.floor(expiresAt / 1000) + ":R>." };
    });
};

const getProposals = async function (userId, incoming) {
    await init();
    const where = { expiresAt: { [Op.gt]: Date.now() } };
    if (incoming) {
        where.receiveId = userId;
    } else {
        where.proposeId = userId;
    }
    return await Proposals.findAll({ where, order: [["expiresAt", "DESC"]], limit: 25 });
};

const cancelProposal = async function (userId) {
    await init();
    return await Proposals.destroy({ where: { proposeId: userId } });
};

const getMarriage = async function (userId) {
    await init();
    return await Members.findByPk(userId);
};

const divorce = async function (userId, expectedPartner, expectedDate) {
    await init();
    return await db.transaction({ type: Transaction.TYPES.IMMEDIATE }, async transaction => {
        const member = await Members.findByPk(userId, { transaction });
        if (!member || member.partnerId !== expectedPartner || member.date !== expectedDate) {
            return false;
        }
        await Members.destroy({
            where: { userId: { [Op.in]: [userId, expectedPartner] } },
            transaction
        });
        return true;
    });
};

const deleteMarriageData = async function (userId) {
    await init();
    await db.transaction({ type: Transaction.TYPES.IMMEDIATE }, async transaction => {
        await Members.destroy({
            where: { [Op.or]: [{ userId }, { partnerId: userId }] },
            transaction
        });
        await removeProposals([userId], transaction);
    });
};

module.exports = { propose, getProposals, cancelProposal, getMarriage, divorce, deleteMarriageData };
