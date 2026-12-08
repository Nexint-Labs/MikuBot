const { Sequelize, DataTypes, Transaction } = require("sequelize");
const { EmbedBuilder } = require("discord.js");

const db = new Sequelize({
    dialect: "sqlite",
    storage: "moderation.sqlite",
    logging: false
});

// Preserve the tables introduced in the previous backport.
const Cases = db.define("portableCase", {
    guildId: DataTypes.STRING,
    caseId: DataTypes.INTEGER,
    action: DataTypes.STRING,
    userId: DataTypes.STRING,
    moderatorId: DataTypes.STRING,
    reason: DataTypes.TEXT
}, {
    indexes: [{ unique: true, fields: ["guildId", "caseId"] }]
});

const Config = db.define("portableConfig", {
    guildId: { type: DataTypes.STRING, primaryKey: true },
    logChannel: DataTypes.STRING
});

// Separate table so existing case records need no schema alteration.
const Lifts = db.define("portableCaseLift", {
    guildId: DataTypes.STRING,
    caseId: DataTypes.INTEGER,
    moderatorId: DataTypes.STRING
}, {
    indexes: [{ unique: true, fields: ["guildId", "caseId"] }]
});

const Settings = db.define("portableSetting", {
    guildId: DataTypes.STRING,
    name: DataTypes.STRING,
    value: DataTypes.JSON
}, {
    indexes: [{ unique: true, fields: ["guildId", "name"] }]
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

const createModerationCase = async function (interaction, action, userId, reason) {
    try {
        await init();
        return await db.transaction({ type: Transaction.TYPES.IMMEDIATE }, async transaction => {
            const guildId = interaction.guildId;
            const last = await Cases.max("caseId", { where: { guildId }, transaction });
            const row = await Cases.create({
                guildId,
                caseId: (last || 0) + 1,
                action,
                userId,
                moderatorId: interaction.user.id,
                reason
            }, { transaction });
            return { error: false, case: row };
        });
    } catch (error) {
        console.error(error);
        return { error: true, desc: "Local case storage failed." };
    }
};

const queryModerationCases = async function (interaction, userId, action = null) {
    try {
        await init();
        const where = { guildId: interaction.guildId, userId };
        if (action !== null) {
            where.action = action;
        }
        const rows = await Cases.findAll({ where, order: [["caseId", "DESC"]], raw: true });
        const lifts = await Lifts.findAll({ where: { guildId: interaction.guildId }, raw: true });
        const lifted = Object.create(null);
        for (const row of lifts) {
            lifted[row.caseId] = row;
        }
        for (const row of rows) {
            row.type = row.action;
            row.liftedAt = null;
            row.liftedBy = null;
            if (lifted[row.caseId]) {
                row.liftedAt = lifted[row.caseId].createdAt;
                row.liftedBy = lifted[row.caseId].moderatorId;
            }
        }
        return { error: false, cases: rows };
    } catch (error) {
        console.error(error);
        return { error: true, desc: "Failed to query local cases." };
    }
};

const liftModerationCase = async function (interaction, caseId) {
    try {
        await init();
        return await db.transaction({ type: Transaction.TYPES.IMMEDIATE }, async transaction => {
            const guildId = interaction.guildId;
            const row = await Cases.findOne({ where: { guildId, caseId, action: "warn" }, transaction });
            if (!row) {
                return { error: true, desc: "Warning not found." };
            }
            const [lift, created] = await Lifts.findOrCreate({
                where: { guildId, caseId },
                defaults: { moderatorId: interaction.user.id },
                transaction
            });
            if (!created) {
                return { error: true, desc: "Warning already lifted." };
            }
            return { error: false };
        });
    } catch (error) {
        console.error(error);
        return { error: true, desc: "Failed to lift warning." };
    }
};

const querySettings = async function (guildId) {
    await init();
    const rows = await Settings.findAll({ where: { guildId } });
    const settings = Object.create(null);
    for (const row of rows) {
        if (row.value !== null) {
            settings[row.name] = row.value;
        }
    }
    return settings;
};

const setSetting = async function (guildId, name, value) {
    await init();
    await Settings.upsert({ guildId, name, value });
};

const containerMaker = async function (interaction, reason, action) {
    return new EmbedBuilder()
        .setTitle("Moderation: " + action)
        .setDescription(("Server: " + interaction.guild.name + "\nReason: " + reason).slice(0, 4096));
};

const moderateContainer = async function (client, guildId, type, description, message, moderator, target, caseId) {
    try {
        await init();
        const config = await Config.findByPk(guildId);
        if (!config?.logChannel) {
            return;
        }
        const channel = await client.channels.fetch(config.logChannel);
        if (!channel || channel.guildId !== guildId || !channel.isTextBased()) {
            return;
        }
        let content = type + ": " + description;
        if (moderator) {
            content += "\nModerator: " + moderator.id;
        }
        if (target) {
            content += "\nTarget: " + target.id;
        }
        if (caseId != null) {
            content += "\nCase: #" + caseId;
        }
        if (message) {
            content += "\nChannel: " + message.channelId;
        }
        await channel.send({ content: content.slice(0, 1900), allowedMentions: { parse: [] } });
    } catch (error) {
        console.error("Moderation log failed", error);
    }
};

module.exports = {
    createModerationCase,
    queryModerationCases,
    liftModerationCase,
    querySettings,
    setSetting,
    containerMaker,
    moderateContainer,
    Config,
    Cases,
    init
};
