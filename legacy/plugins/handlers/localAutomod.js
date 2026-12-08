const { moderateMessage, sendMemberMessage } = require("../../functions/localAutomod.js");

const handleMessage = async function (msg, isEdit) {
    if (msg.partial) {
        msg = await msg.fetch().catch(() => null);
    }

    if (!msg || !msg.guild || msg.author?.bot) {
        return;
    }

    await moderateMessage(msg, isEdit);
};

module.exports = {
    async execute() {
        const { client } = require('../../bot.js');

        if (!client) {
            return;
        }

        client.on("messageCreate", msg => {
            void handleMessage(msg, false).catch(console.error);
        });

        client.on("messageUpdate", (oldMessage, newMessage) => {
            if (!newMessage.partial && oldMessage.content === newMessage.content) {
                return;
            }

            void handleMessage(newMessage, true).catch(console.error);
        });

        client.on("guildMemberAdd", member => {
            void sendMemberMessage(member, "join").catch(console.error);
        });

        client.on("guildMemberRemove", member => {
            void sendMemberMessage(member, "leave").catch(console.error);
        });
    }
};
