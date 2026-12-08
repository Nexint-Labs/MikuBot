// Pre-requisits. Do not touch these.
const { GatewayIntentBits, Partials, ActivityType } = require('discord.js');
let date = new Date();
const moderationIntents = [];
if (process.env.MODERATION_INTENTS === 'true') {
    moderationIntents.push(GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers);
}

module.exports = {

    // Discord Bot stuff
    // This config handles the Discord bot.

    // Bot stuff, including all API keys.
    token: process.env.DISCORD_TOKEN ?? "", // Bot Token
    clientId: process.env.DISCORD_CLIENT_ID ?? "", // Bot Client ID
    devID: process.env.DEV_ID ?? "", // Dev ID
    devGuild: process.env.DEV_GUILD_ID ?? "", // dev guild ID
    tenorKey: process.env.TENOR_API_KEY ?? "", // tenor api key, can leave as is but will result in a lack of tenor functionality - No longer works, left inside for legacy programs.
    klipyKey: process.env.KLIPY_API_KEY ?? "", // klipy api key key - works
    sekaiToken: process.env.SEKAI_TOKEN ?? "",
    intents: [ // All of the bot's permissions
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.DirectMessages,
    ].concat(moderationIntents),
    partials: [ // All of the bot's partials
        Partials.Channel,
        Partials.Message
    ],

    // Developer mode stuff for the economy system. Can be hooked into by other currency plugins.
    devMode: true,
    devMultiplier: 1,
    prodMultiplier: 1,
    devMsg: "This bot is running in dev mode. Developer functions are enabled.",

    // Moderation stuff
    spamLog: 4, // how many messages before logging
    spamDelete: 6, // how many messages before deleting
    spamWarn: 7, // how many messages before warning (trying to DM) - set all values except for dedlay to 2147483647 to effectively disable
    spamDelay: 2, // how many seconds before resetting this amount
    muteWarnCount: 3, // how many warns before getting muted
    muteBanCount: 3, // how many bans before getting muted

    // Custom Auto-warns
    spamWarnReason: "Spamming", // custom auto-warn reason

    // Cosmetic changes. Change these if you wish not to provide credit to me specifically, or change other things about the bot.
    // Crediting OpenBot is still required, or at the very least, making the source code available. Easiest way is to credit OpenBot.
    botActivity: "Thinking About You! | /help",
    botStatus: "online",
    botURL: "", // Bot's URL for streaming. Automatically credits me if the botType is streaming!
    botType: ActivityType.Custom,
    embedURL: "https://nexint.ca/", // credits me in the embed, leave this blank if you want no URL
    embedIconURL: "https://yt3.ggpht.com/iQbC-EMTzqo1GakVCkw9366OcTq8O1otO3Ko2wTdR6hluhyFUS94wBtHaM_AD4qEwX9I2Wtucg=s176-c-k-c0x00ffffff-no-rj-mo", // more credit to me lol
    footerText: "Miku © 2026.",
    warnColor: 0xFFFF00,
    delMsgColor: 0x000000,
    muteColor: 0xFF8000,
    kickColor: 0xFF4000,
    banColor: 0xFF0000,
    pardonColor: 0x00FF00,
    infoColor: 0x00FFFF,
    
    // Known non-working commands.
    // There was supposed to be an auto mod API, but that uh... doesnt exist.
    // This is an OpenBot remnant.
    autoModAPI: false,
    autoModAPIToken: process.env.AUTOMOD_API_TOKEN ?? "",

    // Invite log channel (optional)
    inviteChannelID: process.env.INVITE_CHANNEL_ID ?? "",

    // Emojis
    typeEmoji: "",

    // Web Server
    // This code handles how the web server handles data.

    // Port
    port: 3000,

    // Server
    server: process.env.NEXAPI_URL ?? "", // no slash at the end
    serverToken: process.env.NEXAPI_TOKEN ?? "",
    header: process.env.NEXAPI_HEADER ?? "",
    delay: 300, // delay before checking servers (caching)

    // General settings
    // These affect the bot as a whole.

    // Customize the bot!
    devName: "Nexint",
    botName: "Miku",

    // Note that these commands are buggy, and may not work.
    restart: "start start.bat", // Restart command. This would be different on a linux based system. It would be "sh start.sh".

    // These can be changed, but only if you know what you are doing.
    dateOptions: {
        hour: "numeric",
        minute: "numeric",
        second: "numeric",
    },
    logFormat: `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}-${date.getHours()}-${date.getMinutes()}-${date.getSeconds()}`, // Log format of the bot


    // Do not change these. Used for version checking, command line functionality, and more.
    version: "0.3.0",
    versionID: 10, // nexint raw server version (index.js), plugins are updated independantly
    botChannel: "dev",
    fileCount: 55, // file count, if more files are added / removed the server detects the instance is modified
    mikuVer: "0.3.1",
    mikuChannel: "prod"
}