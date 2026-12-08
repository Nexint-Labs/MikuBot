const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
    path.join(__dirname, "../functions/localAutomod.js"),
    "utf8"
);

const createHarness = function (options = {}) {
    const calls = [];
    const logs = [];
    const timers = [];

    const config = options.config ?? {
        honeypot: "trap"
    };

    const dependencies = {
        "./portableModeration.js": {
            querySettings: async () => config,
            createModerationCase: async (interaction, action) => {
                calls.push(action + "-case");

                if (options.caseFailure) {
                    throw new Error("Database unavailable");
                }

                return { error: false, case: { caseId: 1 } };
            },
            moderateContainer: async (client, guildId, type, description) => {
                logs.push(description);
            },
            containerMaker: async () => ({})
        },
        "./legacyModeration.js": {
            queryLegacyRules: async () => ({ words: [] })
        },
        "./spamTracker.js": {
            trackSpam: () => {
                calls.push("spam");
                return {};
            }
        },
        "./wordFilter.js": {
            detectWordFilter: () => false
        }
    };

    const sandbox = {
        module: { exports: {} },
        require: name => {
            assert.ok(dependencies[name], name);
            return dependencies[name];
        },
        console: { error: () => {} },
        setTimeout: callback => {
            timers.push(callback);
            return { unref: () => {} };
        },
        URL
    };

    vm.runInNewContext(source, sandbox);

    const msg = {
        guildId: "guild",
        channelId: "trap",
        guild: {
            bans: {
                remove: async () => {
                    calls.push("unban");

                    if (options.unbanFailure) {
                        throw new Error("Unban failed");
                    }
                }
            }
        },
        channel: { isThread: () => false },
        author: { id: "member", bot: false },
        client: { user: { id: "bot" } },
        member: {
            bannable: true,
            ban: async () => {
                calls.push("ban");
            }
        },
        content: "message",
        deletable: true,
        delete: async () => {
            calls.push("delete");
        }
    };

    return {
        moderateMessage: sandbox.module.exports.moderateMessage,
        calls,
        logs,
        timers,
        msg
    };
};

test("Honeypot unbans before accessing the case database", async () => {
    const harness = createHarness({ caseFailure: true });

    await harness.moderateMessage(harness.msg);

    assert.deepEqual(harness.calls, [
        "ban",
        "unban",
        "delete",
        "ban-case",
        "unban-case"
    ]);

    assert.deepEqual(harness.logs, ["Member softbanned."]);
});

test("Failed automatic unban is logged without creating a false unban case", async () => {
    const harness = createHarness({ unbanFailure: true });

    await harness.moderateMessage(harness.msg);

    assert.deepEqual(harness.calls, [
        "ban",
        "unban",
        "delete",
        "ban-case"
    ]);

    assert.deepEqual(harness.logs, [
        "Automatic unban failed. Manual intervention required."
    ]);
});

test("Queued messages cannot trigger another softban during the cooldown", async () => {
    const harness = createHarness();

    await harness.moderateMessage(harness.msg);
    await harness.moderateMessage(harness.msg);

    assert.equal(harness.calls.filter(call => call === "ban").length, 1);

    harness.timers[0]();
    await harness.moderateMessage(harness.msg);

    assert.equal(harness.calls.filter(call => call === "ban").length, 2);
});

test("Malformed persisted spam configurations are ignored", async () => {
    const harness = createHarness({
        config: {
            spam: { log: 10, delete: 2, warn: 5, window: 100 }
        }
    });

    await harness.moderateMessage(harness.msg);

    assert.deepEqual(harness.calls, []);
});

test("Valid spam configurations still reach the tracker", async () => {
    const harness = createHarness({
        config: {
            spam: { log: 4, delete: 6, warn: 7, window: 2 }
        }
    });

    await harness.moderateMessage(harness.msg);

    assert.deepEqual(harness.calls, ["spam"]);
});
