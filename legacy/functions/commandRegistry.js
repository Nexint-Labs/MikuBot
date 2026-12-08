// Discord applies separate application command limits to each command type.
// Preserve the original MikuBot commands over newly added redundant shortcuts.
const disabledSlashCommands = new Set([
    "ena",
    "mafuyu",
    "mizuki"
]);

/**
 * Check whether a command should be registered and loaded.
 * @param {Object} data
 * @returns {Boolean}
 */
const isCommandEnabled = function (data) {
    const type = data.type ?? 1;

    if (type === 1 && disabledSlashCommands.has(data.name)) {
        return false;
    }

    return true;
};

/**
 * Validate the global application command payload before sending it to Discord.
 * @param {Array} commands
 * @returns {Object}
 */
const validateCommandLimits = function (commands) {
    const limits = {
        1: 100,
        2: 5,
        3: 5
    };

    const counts = {
        1: 0,
        2: 0,
        3: 0
    };

    for (const command of commands) {
        const type = command.type ?? 1;

        if (Object.hasOwn(counts, type)) {
            counts[type] += 1;
        }
    }

    for (const type of Object.keys(limits)) {
        if (counts[type] > limits[type]) {
            throw new Error(
                "Discord application command limit exceeded for type " +
                type + ": " + counts[type] + "/" + limits[type] +
                ". Disable redundant commands before registration."
            );
        }
    }

    return counts;
};

module.exports = {
    isCommandEnabled,
    validateCommandLimits
};
