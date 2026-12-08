const { optOutIntChk } = require("./optOutIntChk.js");

const optOutChkSingle = async function (member) {
    return await optOutIntChk(member) === -1;
};

const optOutChk = async function (firstMember, secondMember) {
    if (await optOutChkSingle(firstMember)) {
        return true;
    }
    return await optOutChkSingle(secondMember);
};

module.exports = {
    optOutChk,
    optOutChkSingle
};
