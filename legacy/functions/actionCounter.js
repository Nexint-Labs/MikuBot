const { Transaction } = require("sequelize");

/**
 * Increment a legacy counter without changing the table or command interface.
 * An immediate transaction serializes updates from slash and context commands.
 */
const gainAction = async function (model, where) {
    await model.sync();
    return await model.sequelize.transaction({
        type: Transaction.TYPES.IMMEDIATE
    }, async transaction => {
        const [row] = await model.findOrCreate({
            where,
            defaults: { value: 0 },
            transaction
        });
        await row.increment("value", { by: 1, transaction });
        await row.reload({ transaction });
        return row;
    });
};

module.exports = { gainAction };
