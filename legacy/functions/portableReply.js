const { EmbedBuilder } = require("discord.js");
async function replyContainer(interaction, title, lines, type, image) {
    const embed = new EmbedBuilder().setTitle(title).setDescription(lines.join("\n").slice(0,4096)).setColor(type === "warn" ? 0xffa500 : 0x00cccc);
    if (image && typeof image.url === "string" && /^https:\/\//.test(image.url)) embed.setImage(image.url);
    const payload = {embeds:[embed],allowedMentions:{parse:[]}};
    if (interaction.deferred || interaction.replied) return interaction.editReply(payload);
    return interaction.reply(payload);
}
module.exports = {replyContainer};
