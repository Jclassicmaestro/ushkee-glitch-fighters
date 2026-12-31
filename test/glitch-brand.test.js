import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const manifest = JSON.parse(read("game.json"));
const pkg = JSON.parse(read("package.json"));

test("Glitch Fighters has its own project and saved-game identity", () => {
    assert.equal(manifest.name, "Ushkee: Glitch Fighters");
    assert.equal(pkg.name, "ushkee-glitch-fighters");
    assert.deepEqual(pkg.oncyber, { id: "ushkee-glitch-fighters", site: "https://oo.gg" });
    assert.match(read("src/host.js"), /namespace: "ushkee-glitch-fighters"/);
    assert.match(read("src/host.js"), /game: "ushkee-glitch-fighters"/);
    assert.match(read("index.html"), /Ushkee: Glitch Fighters/);
});

test("Branding preserves platform input controls and supported devices", () => {
    assert.deepEqual(manifest.devices, ["desktop", "phone", "gamepad"]);
    assert.deepEqual(manifest.runtime.input.hit, {
        keyboard: ["KeyJ", "KeyE"], touch: "button:Hit", gamepad: "button-x"
    });
    assert.deepEqual(manifest.runtime.input.super, {
        keyboard: ["KeyI", "KeyU"], touch: "button:Burst", gamepad: "right-trigger"
    });
    assert.equal(manifest.party.solo, "solo");
    assert.deepEqual(manifest.party.sizes, [1, 8]);
});
