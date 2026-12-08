const { SlashCommandBuilder } = require("discord.js");

const { replyContainer } = require("../../functions/portableReply.js");

module.exports = {
    module: "shared",

    helpMenu: [
        "- /timestamp: Generates Discord timestamps."
    ],

    cooldown: 5,

    data: new SlashCommandBuilder()
        .setName("timestamp")
        .setDescription("Generate Discord timestamps.")
        .addStringOption(option =>
            option
                .setName("date")
                .setDescription("Date in YYYY-MM-DD format.")
                .setRequired(true))
        .addStringOption(option =>
            option
                .setName("time")
                .setDescription("Time in HH:MM format (24-hour clock).")
                .setRequired(true))
        .addStringOption(option =>
            option
                .setName("offset")
                .setDescription("UTC offset, e.g. -05:00 or +09:00. Defaults to UTC.")),

    async execute(interaction) {

        const date = interaction.options.getString("date", true);
        const time = interaction.options.getString("time", true);

        let offset = interaction.options.getString("offset");

        if (offset === null) {
            offset = "+00:00";
        }

        // Validate the date format.
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            await replyContainer(
                interaction,
                "Timestamp",
                ["Please enter a date in YYYY-MM-DD format."],
                "warn"
            );
            return;
        }

        // Validate the calendar date.
        const calendarDate = new Date(`${date}T00:00:00Z`);

        if (
            Number.isNaN(calendarDate.getTime()) ||
            calendarDate.toISOString().slice(0, 10) !== date
        ) {
            await replyContainer(
                interaction,
                "Timestamp",
                ["Please enter a valid calendar date."],
                "warn"
            );
            return;
        }

        // Validate the time format.
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
            await replyContainer(
                interaction,
                "Timestamp",
                ["Please enter a valid time in HH:MM format."],
                "warn"
            );
            return;
        }

        // Validate the UTC offset.
        if (!/^[+-](0\d|1[0-3]):[0-5]\d$|^[+-]14:00$/.test(offset)) {
            await replyContainer(
                interaction,
                "Timestamp",
                ["Please enter a valid UTC offset, such as -05:00 or +09:00."],
                "warn"
            );
            return;
        }

        // Generate the Unix timestamp.
        const timestamp = Math.floor(
            new Date(`${date}T${time}:00${offset}`).getTime() / 1000
        );

        if (!Number.isFinite(timestamp)) {
            await replyContainer(
                interaction,
                "Timestamp",
                ["Failed to generate a timestamp."],
                "warn"
            );
            return;
        }

        const formats = [
            { name: "Short Time", format: "t" },
            { name: "Long Time", format: "T" },
            { name: "Short Date", format: "d" },
            { name: "Long Date", format: "D" },
            { name: "Short Date and Time", format: "f" },
            { name: "Long Date and Time", format: "F" },
            { name: "Relative Time", format: "R" }
        ];

        const description = [
            `**Unix Timestamp:** \`${timestamp}\``,
            `**UTC Offset:** ${offset}`
        ];

        // Display each timestamp format.
        for (const format of formats) {

            const value = `<t:${timestamp}:${format.format}>`;

            description.push(
                `**${format.name}**`,
                `${value} — \`${value}\``
            );
        }

        await replyContainer(
            interaction,
            "Timestamp",
            description,
            "info",
            null,
            {
                advert: false
            }
        );
    }
};