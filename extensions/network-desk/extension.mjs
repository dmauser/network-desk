// Extension: network-desk (GitHub Copilot CLI adapter)
// Self-contained cloud networking agent that bundles all specialist
// roles and skills. No external extension dependencies required.
//
// Tool definitions and context notes live in ./toolkit.mjs (shared with the
// Claude plugin's ./mcp-server.mjs); this file only wires them into the
// Copilot SDK session and adds the prompt-routing hooks + update check.

import { joinSession } from "@github/copilot-sdk/extension";
import { REGISTRY } from "./registry.mjs";
import {
    createToolkit, PREFIXES, HERE, pub, matchSpecialists, rolePath, skillPath,
} from "./toolkit.mjs";
import { readFile, writeFile, access } from "node:fs/promises";
import { join } from "node:path";

const {
    tools, PRESENCE_NOTE, DIRECT_MENTION, TOOL_USAGE_NOTE, VALIDATION_DIRECTIVE,
} = createToolkit({ host: "copilot" });

// ── Update check ───────────────────────────────────────────────────────
// Lightweight, async, throttled check against the GitHub repo for a newer
// version. Runs at most once every 24h, fully non-blocking, fails silently.
// Opt out via env var NETWORK_DESK_NO_UPDATE_CHECK=1.

const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24h
const UPDATE_MANIFEST_URL = "https://raw.githubusercontent.com/dmauser/network-desk/master/package.json";
const INSTALL_META_PATH = join(HERE, ".install-meta.json");
const UPDATE_STATE_PATH = join(HERE, ".update-check.json");

function semverGt(a, b) {
    const pa = String(a).split(".").map((n) => parseInt(n, 10) || 0);
    const pb = String(b).split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) > (pb[i] || 0)) return true;
        if ((pa[i] || 0) < (pb[i] || 0)) return false;
    }
    return false;
}

async function readJsonSafe(path) {
    try { return JSON.parse(await readFile(path, "utf8")); } catch { return null; }
}

async function checkForUpdate(session) {
    if (process.env.NETWORK_DESK_NO_UPDATE_CHECK === "1") return;

    try {
        const meta = await readJsonSafe(INSTALL_META_PATH);
        const installed = meta?.version;
        if (!installed) return; // no recorded version; nothing to compare against

        const state = (await readJsonSafe(UPDATE_STATE_PATH)) || {};
        if (state.lastCheck && Date.now() - state.lastCheck < UPDATE_CHECK_INTERVAL_MS) return;

        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 4000);
        const res = await fetch(UPDATE_MANIFEST_URL, { signal: ac.signal, headers: { "user-agent": "network-desk-extension" } });
        clearTimeout(timer);
        if (!res.ok) return;
        const remote = await res.json();
        const latest = remote?.version;
        if (!latest) return;

        const newState = { lastCheck: Date.now(), latest, installed };
        await writeFile(UPDATE_STATE_PATH, JSON.stringify(newState, null, 2) + "\n").catch(() => {});

        if (semverGt(latest, installed)) {
            await session.log(
                `network-desk: update available — installed ${installed}, latest ${latest}. ` +
                "Run `npx github:dmauser/network-desk update` to upgrade. See CHANGELOG.md for details. " +
                "(Disable this check with NETWORK_DESK_NO_UPDATE_CHECK=1.)"
            );
        }
    } catch {
        // never crash the extension because of an update check
    }
}

// ── Startup registry validation (logs issues, never crashes) ───────────
// Verifies every role/skill .md referenced by the REGISTRY exists on disk.
// Opt-in (NETWORK_DESK_VALIDATE=1); the tests and plugin builds cover this in CI.

async function fileMissing(path) {
    try { await access(path); return false; } catch { return true; }
}

async function validateRegistry(session) {
    if (process.env.NETWORK_DESK_VALIDATE !== "1") return [];

    const problems = [];
    const checks = [];
    for (const [prefix, def] of Object.entries(REGISTRY)) {
        try { def.trigger.test(""); } catch { problems.push(`invalid trigger regex: ${prefix}`); }
        checks.push(fileMissing(rolePath(prefix)).then((m) => { if (m) problems.push(`missing role md: ${def.dir}`); }));
        for (const skill of Object.keys(def.skills)) {
            checks.push(fileMissing(skillPath(prefix, skill)).then((m) => { if (m) problems.push(`missing skill md: ${prefix}/${skill}`); }));
        }
    }
    await Promise.all(checks);
    if (problems.length) {
        await session.log(`network-desk: registry validation found ${problems.length} issue(s): ${problems.join("; ")}`);
    }
    return problems;
}

// ── Register session ───────────────────────────────────────────────────

// Matches the extension name in any form: @network-desk, network-desk,
// network desk, networkdesk (with or without a leading @).
const MENTION_RE = /(^|[^\w])@?network[\s_-]?desk\b/i;

// ── Hook state ─────────────────────────────────────────────────────────
// Throttle the auto-routing hint: each specialist is announced at most once
// per session so repeated matching prompts don't crowd the context window.
const announcedPrefixes = new Set();
// Presence note is injected on session start AND (belt-and-suspenders) on the
// first user prompt, so the agent learns network-desk exists before it
// decides it doesn't know about it.
let presenceAnnounced = false;

const session = await joinSession({
    tools,
    hooks: {
        onSessionStart: async () => {
            // Fires on startup / new / resume — inject the presence note as
            // session-level context so the agent knows network-desk exists
            // from turn 1 without waiting for a user prompt.
            presenceAnnounced = true;
            return { additionalContext: PRESENCE_NOTE };
        },
        onUserPromptSubmitted: async (input) => {
            if (!input?.prompt) return;

            const parts = [];

            // Fallback in case onSessionStart didn't fire (older CLI builds).
            if (!presenceAnnounced) {
                presenceAnnounced = true;
                parts.push(PRESENCE_NOTE);
            }

            // Strongest signal: the user literally named the extension. Always
            // inject the imperative (not throttled) so a follow-up prompt still
            // gets the nudge if the model previously ignored it.
            const mentioned = MENTION_RE.test(input.prompt);
            if (mentioned) parts.push(DIRECT_MENTION);

            const scanText = mentioned ? input.prompt.replace(MENTION_RE, " ") : input.prompt;
            const matches = matchSpecialists(scanText);
            const fresh = matches.filter((p) => !announcedPrefixes.has(p));

            if (fresh.length > 0) {
                for (const p of fresh) announcedPrefixes.add(p);
                const guidance = fresh
                    .map((p) => `• **${REGISTRY[p].icon} ${REGISTRY[p].domain}** — \`cn_role({ specialist: "${pub(p)}" })\` then \`cn_orchestrate({ specialist: "${pub(p)}" })\``)
                    .join("\n");
                parts.push(
                    `[network-desk] Detected networking intent. The following specialist(s) MUST handle this request:\n${guidance}\n\n` +
                    `Before producing ANY substantive networking answer, you MUST call the matched specialist's role via ` +
                    `\`cn_role({ specialist })\` FIRST. Do NOT answer from prior/general knowledge, and do NOT read the ` +
                    `specialist \`.md\` files under \`specialists/**\` directly. For each specialist call \`cn_role\` then ` +
                    `\`cn_orchestrate\` (with the shown \`specialist\` value), then the relevant \`cn_skill\` calls. ` +
                    `(This routing hint is shown once per specialist per session.)\n\n` +
                    TOOL_USAGE_NOTE,
                );
                // The full validation directive already travels with every
                // cn_role/cn_skill/cn_orchestrate result; inject it here only
                // alongside a fresh routing hint rather than on every turn.
                parts.push(VALIDATION_DIRECTIVE);
            } else if (mentioned && matches.length === 0) {
                parts.push(
                    `[network-desk] No single specialist matched directly. You MUST call \`cn_route\` with the user's ` +
                    `query (or \`cn_capabilities\`) to pick the right specialist BEFORE answering — do NOT answer ` +
                    `networking questions from prior/general knowledge.\n\n` +
                    TOOL_USAGE_NOTE,
                );
            }

            if (parts.length === 0) return;
            return { additionalContext: parts.join("\n\n") };
        },
    },
});

const totalSkills = PREFIXES.reduce((n, p) => n + Object.keys(REGISTRY[p].skills).length, 0);
await session.log(
    `network-desk loaded — ${PREFIXES.length} specialists, ${totalSkills} skills, ${tools.length} tools. Trigger with @network-desk`,
);

// Validate registry against the filesystem (non-blocking).
validateRegistry(session);

// Fire-and-forget update check (throttled to once per 24h, opt-out via env var).
checkForUpdate(session);
