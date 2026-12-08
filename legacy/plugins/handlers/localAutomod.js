const { moderateMessage, sendMemberMessage } = require("../../functions/localAutomod.js");

module.exports = {
    async execute() {
        const { client } = require('../../bot.js');
        if (!client) {
            return;
        }
        client.on("messageCreate", msg => {
            void moderateMessage(msg).catch(console.error);
        });
        client.on("messageUpdate", (oldMessage, newMessage) => {
            void moderateMessage(newMessage, true).catch(console.error);
        });
        client.on("guildMemberAdd", member => {
            void sendMemberMessage(member, "join").catch(console.error);
        });
        client.on("guildMemberRemove", member => {
            void sendMemberMessage(member, "leave").catch(console.error);
        });
    }
};
