const Sequelize = require("sequelize");

const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: "database.sqlite",
    logging: false
});

const optOut = sequelize.define("optout", {
    author: {
        type: Sequelize.STRING,
        unique: true
    }
});

let ready;

const optOutIntChk = async function (guildMember, id) {
    if (!ready) {
        ready = optOut.sync().catch(error => {
            ready = null;
            throw error;
        });
    }
    await ready;

    const row = await optOut.findOne({
        where: { author: guildMember.id }
    });

    if (row) {
        return -1;
    }
    return 0;
};

module.exports = {
    optOutIntChk
};
