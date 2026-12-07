const Sequelize = require('sequelize');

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
    value: {
        type: Sequelize.INTEGER,
    },
    name: {
        type: Sequelize.INTEGER,
    },
    multiplier: {
        type: Sequelize.INTEGER,
    },
    bankValue: {
        type: Sequelize.DOUBLE,
    },
});

const abbrevBalance = async function (coins) {
    // interaction.user is the object representing the User who ran the command
    // interaction.member is the GuildMember object, which represents the user in the specific guild
    let coinCount = coins;
    let coinValue = coinCount;
    let coinValues = ['K', 'M', 'B', 'T', 'Q', 'QT', 'S', 'SP', 'O', 'N',
        'D', 'UD', 'DD', 'TD', 'QD', 'QND', 'SD', 'SPD', 'OD', 'ND',
        'VT', 'UVT', 'DVT', 'TVT', 'QVT', 'QNVT', 'SVT', 'SPVT', 'OVT', 'NVT',
        'TT', 'UTT', 'DTT', 'TTT', 'QTT', 'QNTT', 'STT', 'SPTT', 'OTT', 'NTT', 
        'QRT', 'UQT', 'DQT', 'TQT', 'QQT', 'QNQT', 'SQT', 'SPQT', 'OQT', 'NQT', 
        'QTT', 'UQTT', 'DQTT', 'TQTT', 'QQTT', 'QNQTT', 'SQTT', 'SPQTT', 'OQTT', 'NQTT', 
        'ST', 'UST', 'DST', 'TSR', 'QST', 'QNST', 'SST', 'SPST', 'OST', 'NST', 
        'SPT', 'USPT', 'DSPT', 'TSPT', 'QSPT', 'QNSPT', 'SSPT', 'SPSPT', 'OSPT', 'NSPT', 
        'OT', 'UOT', 'DOT', 'TOT', 'QOT', 'QNOT', 'SOT', 'SPOT', 'OOT', 'NOT', 
        'NT', 'UNT', 'DNT', 'TNT', 'QNT', 'QNNT', 'SNT', 'SPNT', 'ONT', 'NNT', 
        'DT', 'UDT', 'DDT', 'TDT', 'QDT', 'QNDT', 'SDT', 'SPDT', 'ODT', 'NDT', 
        '' // this is when the coin value is infinity
    ]
    let j = 0;
    coinCount = coinCount * 100;
    while (coinCount > 99999 && j < coinValues.length) {
        coinCount = Math.floor(coinCount / 1000);
        coinValue = (coinCount / 100) + " " + coinValues[j]
        j += 1;
    }
    j = 0;
    while (coinCount < -99999 && j < coinValues.length) {
        coinCount = Math.ceil(coinCount / 1000);
        coinValue = (coinCount / 100) + " " + coinValues[j]
        j += 1;
    }
    if(!(isNaN(Number(coinValue)))){
        coinValue = Math.floor(coinValue * 100) / 100
    }
    let values = {
        displayValue: coinValue,
        value: Math.floor(coins * 100) / 100
    }
    return values
}

module.exports = {
    abbrevBalance,
};