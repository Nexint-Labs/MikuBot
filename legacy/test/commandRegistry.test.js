const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
    isCommandEnabled,
    validateCommandLimits
} = require("../functions/commandRegistry.js");

test("Only the redundant character shortcuts are disabled", () => {
    for (const name of ["ena", "mafuyu", "mizuki"]) {
        assert.equal(isCommandEnabled({ name }), false);
        assert.equal(isCommandEnabled({ name, type: 3 }), true);
    }

    for (const name of ["gif-pjsk", "gif", "kana", "miku", "automod"]) {
        assert.equal(isCommandEnabled({ name }), true);
    }
});

test("103 slash commands and two context menus fit after filtering", () => {
    const commands = [];

    for (let i = 0; i < 100; i++) {
        commands.push({ name: "command-" + i });
    }

    for (const name of ["ena", "mafuyu", "mizuki"]) {
        commands.push({ name, type: 1 });
    }

    commands.push({ name: "Boop!", type: 3 });
    commands.push({ name: "Poke!", type: 3 });

    assert.throws(
        () => validateCommandLimits(commands),
        /103\/100/
    );

    const enabled = commands.filter(isCommandEnabled);

    assert.equal(enabled.length, 102);
    assert.deepEqual(
        validateCommandLimits(enabled),
        { 1: 100, 2: 0, 3: 2 }
    );
});

test("Context menus have independent limits", () => {
    const commands = [];

    for (let i = 0; i < 6; i++) {
        commands.push({ name: "context-" + i, type: 3 });
    }

    assert.throws(
        () => validateCommandLimits(commands),
        /6\/5/
    );
});
