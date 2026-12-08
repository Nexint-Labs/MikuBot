const { EmbedBuilder } = require("discord.js");
const { infoColor, warnColor, embedIconURL, footerText } = require("../config.js");

const replyContainer = async function (interaction, title, lines, type, image) {
    let color = infoColor;
    if (type === "warn") {
        color = warnColor;
    }
    const embed = new EmbedBuilder()
        .setTitle(title)
        .setDescription(lines.join("\n").slice(0, 4096))
        .setColor(color)
        .setTimestamp();

    if (footerText) {
        embed.setFooter({ text: footerText, iconURL: embedIconURL || undefined });
    }
    if (image && typeof image.url === "string" && /^https:\/\//.test(image.url)) {
        embed.setImage(image.url);
    }
    const payload = { embeds: [embed], allowedMentions: { parse: [] } };
    if (interaction.deferred || interaction.replied) {
        return await interaction.editReply(payload);
    }
    return await interaction.reply(payload);
};

module.exports = { replyContainer };
