const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const { searchGif } = require("./portableGifs.js");
const { infoColor, footerText, embedIconURL } = require("../config.js");

const createCharacterGif = function (name, displayName, query) {
    return {
        cooldown: 5,
        data: new SlashCommandBuilder()
            .setName(name)
            .setDescription("Pulls a gif of " + displayName + "!"),
        async execute(interaction) {
            await interaction.deferReply();
            const result = await searchGif(query);
            if (!result) {
                return await interaction.editReply("Could not find a GIF. Check the Klipy configuration.");
            }

            const embed = new EmbedBuilder()
                .setColor(infoColor)
                .setTitle("Found a " + displayName + " GIF!")
                .setDescription("-# Via Klipy API.")
                .setImage(result.shortURL)
                .setURL(result.url)
                .setTimestamp()
                .setFooter({ text: footerText, iconURL: embedIconURL });

            await interaction.editReply({ embeds: [embed] });
        }
    };
};

module.exports = { createCharacterGif };
