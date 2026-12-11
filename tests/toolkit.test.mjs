// Unit tests for the shared toolkit (used by the Copilot extension and the
// Claude MCP server). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { REGISTRY, MCP_VALIDATION_DIRECTIVE, buildValidationDirective } from "../extensions/network-desk/registry.mjs";
import {
    createToolkit, resolveSpecialist, normalizeSkillName, inferSpecialistFromSkill,
    rolePath, skillPath, PREFIXES,
} from "../extensions/network-desk/toolkit.mjs";

const text = (r) => (typeof r === "string" ? r : r.textResultForLlm);

test("every registry role and skill file exists", () => {
    for (const p of PREFIXES) {
        assert.ok(existsSync(rolePath(p)), `missing role: ${p}`);
        for (const s of Object.keys(REGISTRY[p].skills)) assert.ok(existsSync(skillPath(p, s)), `missing skill: ${p}/${s}`);
    }
});

test("exposes exactly the five parameterized tools", () => {
    const { tools } = createToolkit();
    assert.deepEqual(tools.map((t) => t.name), ["cn_capabilities", "cn_route", "cn_role", "cn_orchestrate", "cn_skill"]);
});

test("specialist resolution accepts cn_ ids, aliases and dir names; rejects prototype keys", () => {
    assert.equal(resolveSpecialist("cn_vnet"), "vnet");
    assert.equal(resolveSpecialist("FW"), "fw");
    assert.equal(resolveSpecialist("firewall-engineer"), "fw");
    for (const bad of ["constructor", "toString", "__proto__", "hasOwnProperty", "", null]) {
        assert.equal(resolveSpecialist(bad), null, String(bad));
    }
});

test("skill-name normalization tolerates legacy forms", () => {
    assert.equal(normalizeSkillName("vnet", "cn_vnet_skill_address_planner"), "address-planner");
    assert.equal(normalizeSkillName("vnet", "address_planner"), "address-planner");
    assert.equal(inferSpecialistFromSkill("fw_skill_rule_audit"), "fw");
    assert.equal(inferSpecialistFromSkill("constructor_skill_x"), null);
});

test("cn_skill loads content with the validation policy and rejects unknown skills", async () => {
    const { tools } = createToolkit();
    const skill = tools.find((t) => t.name === "cn_skill");
    const ok = await skill.handler({ specialist: "cn_vnet", skill: "subnet-calculator" });
    assert.equal(typeof ok, "string");
    assert.ok(ok.startsWith("[VALIDATION POLICY"));
    const bad = await skill.handler({ specialist: "cn_vnet", skill: "constructor" });
    assert.equal(bad.resultType, "failure");
    const legacy = await skill.handler({ skill: "cn_fw_skill_rule_audit" });
    assert.equal(typeof legacy, "string");
});

test("cn_route matches firewall intent", async () => {
    const { tools } = createToolkit();
    const out = text(await tools.find((t) => t.name === "cn_route").handler({ query: "audit my Palo Alto firewall rules" }));
    assert.match(out, /cn_fw/);
});

test("copilot host keeps the historical directive; claude host swaps the install commands", () => {
    assert.equal(buildValidationDirective("copilot"), MCP_VALIDATION_DIRECTIVE);
    const claude = buildValidationDirective("claude");
    assert.match(claude, /claude mcp add --transport http microsoft-learn/);
    assert.doesNotMatch(claude, /copilot mcp add/);
    assert.doesNotMatch(createToolkit({ host: "claude" }).PRESENCE_NOTE, /copilot mcp add/);
});

test("claude host points report-builder at the bundled renderers", async () => {
    const { tools } = createToolkit({ host: "claude" });
    const out = await tools.find((t) => t.name === "cn_skill").handler({ specialist: "cn_doc", skill: "html-report" });
    assert.match(out, /renderer location/);
    const vnet = await tools.find((t) => t.name === "cn_skill").handler({ specialist: "cn_vnet", skill: "subnet-calculator" });
    assert.doesNotMatch(vnet, /renderer location/);
});
