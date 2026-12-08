const escapeRegex = function (value) {
    return value.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );
};

const detectWordFilter = function (msg, rules) {
    const content = msg.content.toLowerCase();

    for (const rule of rules) {
        if (
            typeof rule.word !== "string" ||
            !rule.word.trim()
        ) {
            continue;
        }

        // Server-wide rules apply everywhere.
        // Threads also inherit parent channel rules.
        if (
            rule.channelId !== null &&
            rule.channelId !== msg.channelId &&
            !(
                msg.channel?.isThread() &&
                rule.channelId === msg.channel.parentId
            )
        ) {
            continue;
        }

        const word = rule.word.toLowerCase();

        if (!rule.strict) {
            if (content.includes(word)) {
                return rule;
            }

            continue;
        }

        const escaped = escapeRegex(word);

        const regex = new RegExp(
            `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`,
            "u"
        );

        if (regex.test(content)) {
            return rule;
        }
    }

    return null;
};

module.exports = {
    detectWordFilter
};