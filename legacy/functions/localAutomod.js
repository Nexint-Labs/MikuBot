const { querySettings, createModerationCase, moderateContainer, containerMaker } = require("./portableModeration.js");
const { trackSpam } = require("./spamTracker.js");
const { detectWordFilter } = require("./wordFilter.js");

const whitelist = [
    "tenor.com",
    "cdn.discordapp.com",
    "cdn.discord.com",
    "cdn.discord.gg",
    "media.discordapp.net",
    "klipy.com"
];

const pending = Object.create(null);

const isBypassed = function (msg, channels) {
    if (!Array.isArray(channels)) {
        return false;
    }
    return channels.includes(msg.channelId) ||
        (msg.channel.isThread() && channels.includes(msg.channel.parentId));
};

const checkLinks = function (content, config, msg) {
    // Explicit URLs and Discord invites; no external link parser required.
    const links = content.match(/(?:https?:\/\/|www\.|discord\.gg\/|discord(?:app)?\.com\/invite\/)[^\s<>]+/gi) ?? [];
    for (const link of links) {
        try {
            let input = link;
            if (!/^https?:\/\//i.test(input)) {
                input = "https://" + input;
            }
            const url = new URL(input);
            const host = url.hostname.toLowerCase();
            const path = url.pathname.toLowerCase();
            if (config.invite && !isBypassed(msg, config.bypassInvite)) {
                if (host === "discord.gg" || ((host === "discord.com" || host === "discordapp.com") && path.startsWith("/invite/"))) {
                    return "Discord invites are not allowed here.";
                }
            }
            if (config.links && !isBypassed(msg, config.bypassLinks)) {
                if (!whitelist.includes(host) && !(host === "discord.com" && path.startsWith("/channels/"))) {
                    return "Links are not allowed here.";
                }
            }
        } catch (error) {
            continue;
        }
    }
    return null;
};

const warnUser = async function (msg, reason) {
    const shim = {
        guildId: msg.guildId,
        guild: msg.guild,
        user: msg.client.user
    };
    const result = await createModerationCase(shim, "warn", msg.author.id, reason);
    if (result.error) {
        console.error(result.desc);
        return;
    }
    try {
        const embed = await containerMaker(shim, reason, "warn");
        await msg.author.send({ embeds: [embed] });
    } catch (error) {
        console.error("Could not DM moderation warning:", error.message);
    }
    await moderateContainer(msg.client, msg.guildId, "warn", reason, msg, msg.client.user, msg.author, result.case.caseId);
};

const moderateMessage = async function (msg, isEdit = false) {
    if (!msg.guild || !msg.author || msg.author.bot || typeof msg.content !== "string") {
        return;
    }
    const config = await querySettings(msg.guildId);

    if (!isEdit && config.honeypot === msg.channelId) {
        const key = msg.guildId + ":" + msg.author.id;
        if (pending[key]) {
            return;
        }
        pending[key] = true;
        try {
            if (!msg.member?.bannable) {
                return;
            }
            await msg.member.ban({ reason: "Triggered server honeypot.", deleteMessageSeconds: 0 });
            const shim = { guildId: msg.guildId, user: msg.client.user };
            const result = await createModerationCase(shim, "ban", msg.author.id, "Triggered server honeypot.");
            try {
                await msg.guild.bans.remove(msg.author.id, "Honeypot automatic unban.");
                await createModerationCase(shim, "unban", msg.author.id, "Honeypot automatic unban.");
                await moderateContainer(msg.client, msg.guildId, "honeypot", "Member softbanned.", msg, msg.client.user, msg.author, result.case?.caseId);
            } catch (error) {
                console.error("Automatic unban failed:", error);
                await moderateContainer(msg.client, msg.guildId, "honeypot", "Automatic unban failed. Manual intervention required.", msg, msg.client.user, msg.author, result.case?.caseId);
            }
        } finally {
            delete pending[key];
        }
        return;
    }

    let reason = null;
    let formalWarning = false;
    if (!isEdit && config.spam) {
        const result = trackSpam(msg, config.spam);
        if (result.log) {
            await moderateContainer(msg.client, msg.guildId, "spam", "Potential spam: " + result.count + " messages.", msg, msg.client.user, msg.author);
        }
        if (result.delete) {
            reason = "Spamming";
            formalWarning = result.warn;
        }
    }
    if (reason === null) {
        reason = checkLinks(msg.content, config, msg);
    }
    if (reason === null) {
        const rules = [];
        for (const name of Object.keys(config)) {
            if (name.startsWith("word:") && config[name]) {
                rules.push(config[name]);
            }
        }
        if (detectWordFilter(msg, rules)) {
            reason = "Message contained a blocked word.";
        }
    }
    if (reason !== null && msg.deletable) {
        await msg.delete();
        await moderateContainer(msg.client, msg.guildId, "automod", reason, msg, msg.client.user, msg.author);
        if (formalWarning) {
            await warnUser(msg, reason);
        }
    }
};

const sendMemberMessage = async function (member, name) {
    const config = await querySettings(member.guild.id);
    const settings = config[name];
    if (!settings) {
        return;
    }
    const channel = await member.guild.channels.fetch(settings.channelId).catch(() => null);
    if (!channel?.isTextBased()) {
        return;
    }
    const values = {
        user: member.toString(),
        username: member.displayName,
        server: member.guild.name,
        membercount: String(member.guild.memberCount)
    };
    const content = settings.message.replace(/\$\{(user|username|server|membercount)\}/gi, (match, name) => values[name.toLowerCase()]);
    await channel.send({ content: content.slice(0, 2000), allowedMentions: { parse: [] } });
};

module.exports = { moderateMessage, sendMemberMessage };
