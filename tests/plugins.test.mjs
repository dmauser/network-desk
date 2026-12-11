// The generated plugin bundles must match their sources (run `npm run build:plugin`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const script = (name) => fileURLToPath(new URL(`../extensions/network-desk/scripts/${name}`, import.meta.url));

test("Claude plugin bundle is up to date", () => {
    execFileSync(process.execPath, [script("build-claude-plugin.mjs"), "--check"], { cwd: root, stdio: "pipe" });
});

test("Copilot plugin.json declares skills as objects (SRE Agent discovery)", () => {
    const manifest = JSON.parse(readFileSync(new URL("../plugins/network-desk/.github/plugin/plugin.json", import.meta.url), "utf8"));
    assert.ok(manifest.skills.length >= 21);
    for (const s of manifest.skills) {
        assert.equal(typeof s, "object");
        assert.ok(s.name && s.path && s.description && Array.isArray(s.tools), JSON.stringify(s));
    }
});

test("Copilot and Claude plugin versions match package.json", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const copilot = JSON.parse(readFileSync(new URL("../plugins/network-desk/.github/plugin/plugin.json", import.meta.url), "utf8"));
    const claude = JSON.parse(readFileSync(new URL("../plugins/network-desk-claude/.claude-plugin/plugin.json", import.meta.url), "utf8"));
    assert.equal(copilot.version, pkg.version);
    assert.equal(claude.version, pkg.version);
});
