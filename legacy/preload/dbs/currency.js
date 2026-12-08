const { initCurrency } = require("../../functions/currency.js");

module.exports = {
    async execute() {
        await initCurrency();
        console.log("Currency DBs loaded!");
    }
};
