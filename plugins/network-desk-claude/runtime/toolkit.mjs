// Network Desk toolkit — host-neutral tool definitions (dependency-free).
//
// The five parameterized tools (cn_capabilities, cn_route, cn_role,
// cn_orchestrate, cn_skill) plus the context notes that steer the model. Two
// thin transport adapters consume this module:
//   • extension.mjs  — GitHub Copilot CLI extension (joinSession + hooks)
//   • mcp-server.mjs — stdio MCP server for the Claude Code / Claude Desktop plugin
//
// Only node:* builtins are imported, so the MCP server runs on a bare Node 18+.
// Everything is derived from REGISTRY (registry.mjs), the single source of truth.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { REGISTRY, buildValidationDirective, buildValidationNote } from "./registry.mjs";

export const HERE = dirname(fileURLToPath(import.meta.url));
export const SPECIALISTS = join(HERE, "specialists");
export const RENDERERS = join(HERE, "renderers");
export const PREFIXES = Object.keys(REGISTRY);
export const GUARDRAIL = "Analysis only — verify against vendor documentation before applying.";

// Canonical public identifier for a specialist, e.g. "vnet" -> "cn_vnet".
// REGISTRY stays keyed by the short prefix internally; the cn_ form is what
// users/the model pass as the `specialist` argument and what all output shows.
export const pub = (prefix) => `cn_${prefix}`;

// ── Resolution & normalization helpers ─────────────────────────────────

// Accepts the canonical "cn_vnet" form, the bare alias "vnet", or the
// directory name "vnet-architect" (all case-insensitive). Returns the short
// REGISTRY key, or null.
export function resolveSpecialist(raw) {
    if (!raw) return null;
    let key = String(raw).trim().toLowerCase();
    key = key.replace(/^cn[_-]/, ""); // strip canonical cn_ prefix if present
    if (Object.hasOwn(REGISTRY, key)) return key;
    for (const [prefix, def] of Object.entries(REGISTRY)) {
        if (def.dir === key) return prefix;
    }
    return null;
}

// Accepts a skill in any of these forms and returns the canonical kebab name:
//   "address-planner", "address_planner", "vnet_skill_address_planner",
//   "skill_address_planner", "vnet-skill-address-planner", "cn_vnet_skill_address_planner"
export function normalizeSkillName(prefix, raw) {
    let s = String(raw || "").trim().toLowerCase();
    s = s.replace(/^cn[_-]/, ""); // tolerate canonical "cn_<prefix>_skill_" form
    if (prefix) s = s.replace(new RegExp(`^${prefix}[_-]skill[_-]`), "");
    s = s.replace(/^[a-z0-9]+[_-]skill[_-]/, ""); // any "<prefix>_skill_" form
    s = s.replace(/^skill[_-]/, "");
    s = s.replace(/_/g, "-");
    return s;
}

// If a caller passes a legacy full name as the skill (e.g. "fw_skill_rule_audit"
// or "cn_fw_skill_rule_audit") without a specialist, infer the specialist from
// the leading prefix.
export function inferSpecialistFromSkill(raw) {
    const m = String(raw || "").trim().toLowerCase()
        .replace(/^cn[_-]/, "")
        .match(/^([a-z0-9]+)[_-]skill[_-]/);
    if (m && Object.hasOwn(REGISTRY, m[1])) return m[1];
    return null;
}

// Specialists whose trigger regex matches `text`.
export function matchSpecialists(text) {
    const s = String(text || "");
    return PREFIXES.filter((p) => REGISTRY[p].trigger.test(s));
}

// ── File loader ────────────────────────────────────────────────────────

// Specialist role/skill files are immutable for the lifetime of a process, so
// cache successful reads. Failures are not cached.
const fileCache = new Map();

export async function loadFile(path) {
    const cached = fileCache.get(path);
    if (cached !== undefined) return cached;
    try {
        const content = await readFile(path, "utf8");
        fileCache.set(path, content);
        return content;
    } catch (err) {
        return { textResultForLlm: `Failed to load: ${err.message}`, resultType: "failure" };
    }
}

export const rolePath = (prefix) =>
    join(SPECIALISTS, REGISTRY[prefix].dir, "agents", `${REGISTRY[prefix].dir}.md`);
export const skillPath = (prefix, skill) =>
    join(SPECIALISTS, REGISTRY[prefix].dir, "skills", skill, "SKILL.md");

// ── Toolkit factory ────────────────────────────────────────────────────
//
// host: "copilot" | "claude". Controls host-specific wording only (MCP install
// commands, renderer location); tool names, schemas and behaviour are identical.

export function createToolkit({ host = "copilot" } = {}) {
    const isClaude = host === "claude";
    const VALIDATION_DIRECTIVE = buildValidationDirective(host);
    const VALIDATION_NOTE = buildValidationNote(host);

    // Prepend the per-cloud docs-MCP validation policy to loaded specialist content
    // (role/skill markdown) so the directive travels with every engaged specialist.
    // Non-string content (load failures) passes through untouched.
    function withPolicy(content) {
        if (typeof content !== "string") return content;
        return `[VALIDATION POLICY — read first]\n${VALIDATION_DIRECTIVE}\n\n---\n\n${content}`;
    }

    // In plugin installs the renderers live next to this file, not at the
    // extension-install paths the report-builder skill docs probe. Tell the model.
    const RENDERER_NOTE = isClaude
        ? `\n\n[network-desk — renderer location] In this Claude plugin install the Python renderers are at:\n` +
          `\`${RENDERERS}\`\n` +
          "Set RENDERERS to that path (it takes precedence over the extension-install candidate paths below)."
        : "";

    const friendlyName = (p) => REGISTRY[p].name || REGISTRY[p].domain;

    let capabilitiesSummary = null;
    function buildCapabilitiesSummary() {
        if (capabilitiesSummary !== null) return capabilitiesSummary;
        const rows = PREFIXES
            .map((p) => `| ${REGISTRY[p].icon} | ${friendlyName(p)} | \`${pub(p)}\` | ${REGISTRY[p].summary || ""} |`)
            .join("\n");
        capabilitiesSummary = `**Network Desk** is loaded and offers **${PREFIXES.length} networking specialists**, each analysis-only (no changes applied). Render the following as a Markdown table exactly as given — do not expand it into a list.

| | Specialist | Invoke as | Example use |
|---|-----------|-----------|-------------|
${rows}

Coverage spans **Azure, AWS, and GCP**, plus **14 firewall vendors** (Palo Alto, Fortinet, Check Point, Cisco, etc.).

**How to use:** describe your goal in plain language and the coordinator routes automatically. Internally: \`cn_route\` (find specialist) · \`cn_role\` (load role) · \`cn_orchestrate\` (workflow + full skill catalog for a specialist) · \`cn_skill\` (load one skill). The **Invoke as** id (e.g. \`cn_vnet\`) is passed as the \`specialist\` *argument*, not as a tool name.`;
        return capabilitiesSummary;
    }

    function buildOrchestrator(prefix) {
        const def = REGISTRY[prefix];
        const skillLines = Object.entries(def.skills)
            .map(([name, desc]) => `  - \`${name}\` — ${desc}`)
            .join("\n");
        return `You are now operating as the **${def.dir}** agent — ${def.icon} ${def.domain}.

Workflow:
1. Call \`cn_role\` with { specialist: "${pub(prefix)}" } to load the full role definition (do this first).
2. For each relevant skill, call \`cn_skill\` with { specialist: "${pub(prefix)}", skill: "<name>" }.

Available skills (pass the name as the \`skill\` argument):
${skillLines}

${def.guidance}

IMPORTANT: Names such as \`${pub(prefix)}_skill_<name>\` or \`${pub(prefix)}_role\` that may appear in
documentation are references only — they are NOT callable tools. Always invoke skills via
\`cn_skill\` and the role via \`cn_role\`. End every analysis with:
"${GUARDRAIL}"

${VALIDATION_DIRECTIVE}`;
    }

    function routeQuery(query) {
        const matches = matchSpecialists(query);
        if (matches.length === 0) {
            return "No specialist matched. Call `cn_capabilities` for the full map.\nAvailable specialists: " +
                PREFIXES.map((p) => `${pub(p)} (${REGISTRY[p].domain})`).join(", ");
        }
        const lines = [`Matched ${matches.length} specialist(s). Recommended call sequence:\n`];
        for (const p of matches) {
            const def = REGISTRY[p];
            const firstSkill = Object.keys(def.skills)[0];
            lines.push(`### ${def.icon} ${def.domain}`);
            lines.push("```");
            lines.push(`cn_role({ specialist: "${pub(p)}" })`);
            lines.push(`cn_orchestrate({ specialist: "${pub(p)}" })`);
            lines.push(`cn_skill({ specialist: "${pub(p)}", skill: "${firstSkill}" })   # ...and other skills as needed`);
            lines.push("```");
            lines.push("");
        }
        lines.push("Do not call legacy tool names like `" + pub(matches[0]) + "_role` directly — they are not registered tools.");
        return lines.join("\n");
    }

    function unknownSpecialistMsg(raw) {
        return {
            textResultForLlm:
                `Unknown specialist "${raw}". Call \`cn_skill\`/\`cn_role\`/\`cn_orchestrate\` with one of these \`specialist\` values:\n` +
                PREFIXES.map((p) => `- ${pub(p)} — ${REGISTRY[p].domain}`).join("\n"),
            resultType: "failure",
        };
    }

    // ── Tools (parameterized — only 5 registered, well under the 128 limit) ──

    const SPECIALIST_PARAM = {
        type: "string",
        enum: PREFIXES.map(pub),
        description:
            "The specialist to engage. One of: " +
            PREFIXES.map((p) => `${pub(p)} (${REGISTRY[p].domain})`).join("; ") +
            ". Bare forms (vnet, fw, …) are also accepted as aliases.",
    };

    const tools = [
        {
            name: "cn_capabilities",
            description: `Returns a structured map of all ${PREFIXES.length} cloud networking specialists and their skills, plus how to invoke them via cn_role/cn_orchestrate/cn_skill. Use to discover what networking capabilities are available.`,
            parameters: { type: "object", properties: {} },
            skipPermission: true,
            handler: async () => buildCapabilitiesSummary(),
        },
        {
            name: "cn_route",
            description: "Given a cloud networking query, returns the recommended specialist(s) and the exact cn_role/cn_orchestrate/cn_skill calls to make. Use when unsure which specialist handles a request.",
            parameters: {
                type: "object",
                properties: { query: { type: "string", description: "The user's networking query or task description" } },
                required: ["query"],
            },
            skipPermission: true,
            handler: async (args) => routeQuery(args?.query),
        },
        {
            name: "cn_role",
            description: "Load a cloud networking specialist's role definition (persona, workflow, guardrails). Call this first when engaging a specialist. Select the specialist via the `specialist` argument — there are no per-specialist role tools.",
            parameters: {
                type: "object",
                properties: { specialist: SPECIALIST_PARAM },
                required: ["specialist"],
            },
            skipPermission: true,
            handler: async (args) => {
                const prefix = resolveSpecialist(args?.specialist);
                if (!prefix) return unknownSpecialistMsg(args?.specialist);
                const out = withPolicy(await loadFile(rolePath(prefix)));
                return prefix === "doc" && typeof out === "string" ? out + RENDERER_NOTE : out;
            },
        },
        {
            name: "cn_orchestrate",
            description: "Return the step-by-step orchestration workflow and skill catalog for a cloud networking specialist. Select the specialist via the `specialist` argument.",
            parameters: {
                type: "object",
                properties: { specialist: SPECIALIST_PARAM },
                required: ["specialist"],
            },
            skipPermission: true,
            handler: async (args) => {
                const prefix = resolveSpecialist(args?.specialist);
                if (!prefix) return unknownSpecialistMsg(args?.specialist);
                return buildOrchestrator(prefix);
            },
        },
        {
            name: "cn_skill",
            description: "Load deep domain guidance for a specific specialist skill. Provide `specialist` (e.g. \"cn_vnet\") and `skill` (e.g. \"address-planner\"). Legacy names like \"cn_vnet_skill_address_planner\" are also accepted as the `skill` value. Call cn_capabilities or cn_orchestrate to see valid skills.",
            parameters: {
                type: "object",
                properties: {
                    specialist: { ...SPECIALIST_PARAM, description: SPECIALIST_PARAM.description + " May be omitted if `skill` is a legacy full name like \"cn_vnet_skill_address_planner\"." },
                    skill: { type: "string", description: "The skill name, e.g. \"address-planner\". Underscores and legacy \"<specialist>_skill_\" prefixes are tolerated." },
                },
                required: ["skill"],
            },
            skipPermission: true,
            handler: async (args) => {
                const prefix = resolveSpecialist(args?.specialist) || inferSpecialistFromSkill(args?.skill);
                if (!prefix) return unknownSpecialistMsg(args?.specialist);
                const def = REGISTRY[prefix];
                const skill = normalizeSkillName(prefix, args?.skill);
                if (!Object.hasOwn(def.skills, skill)) {
                    return {
                        textResultForLlm:
                            `Unknown skill "${args?.skill}" for specialist "${pub(prefix)}" (${def.domain}).\n` +
                            `Call \`cn_skill\` with one of these \`skill\` values:\n` +
                            Object.keys(def.skills).map((s) => `- ${s}`).join("\n"),
                        resultType: "failure",
                    };
                }
                const out = withPolicy(await loadFile(skillPath(prefix, skill)));
                return prefix === "doc" && typeof out === "string" ? out + RENDERER_NOTE : out;
            },
        },
    ];

    // ── Context notes ──────────────────────────────────────────────────

    const TOOL_USAGE_NOTE =
        "You MUST use ONLY these network-desk tools: `cn_route`, `cn_role`, `cn_orchestrate`, `cn_skill`, `cn_capabilities`. " +
        "You MUST NOT read, open, list, or search the specialist files under `specialists/**` directly with any file/view/glob/grep/shell tool. " +
        "Always load specialist content via the registered `cn_role`, `cn_orchestrate`, and `cn_skill` tools — never by reading the `.md` files yourself. " +
        "Names like `cn_vnet_role` or `vnet_skill_address_planner` are NOT registered tools; select the specialist and skill via arguments, e.g. `cn_skill({ specialist: \"cn_vnet\", skill: \"address-planner\" })`. " +
        "Respond to the user in natural language — do not list or expose internal tool names.";

    const SPECIALIST_INLINE = PREFIXES.map((p) => `${REGISTRY[p].icon} ${REGISTRY[p].domain} (${pub(p)})`).join(", ");

    // Canonical on-disk layout for any artifact a specialist produces.
    const OUTPUT_CONVENTION =
        "OUTPUT FILES (REQUIRED LAYOUT): When you save ANY generated artifact to disk — diagrams, reports, or generated " +
        "configs/IaC — place it under a `network-desk/` folder in the current working directory, organized by specialist " +
        "then artifact type:\n" +
        "  network-desk/<specialist>/diagrams/  — Mermaid (.mmd), Excalidraw (.excalidraw), draw.io (.drawio)\n" +
        "  network-desk/<specialist>/reports/   — .md, .html, .pdf, .docx, .xlsx\n" +
        "  network-desk/<specialist>/configs/   — generated IaC, firewall/device configs, scripts\n" +
        "`<specialist>` is the specialist's kebab-case name (e.g. vnet-architect, firewall-engineer, iac-generator, pricing-analyst). " +
        "Name files `<kebab-topic>-<YYYYMMDD>.<ext>` (e.g. `hub-spoke-3region-20260528.drawio`). Create missing subfolders. " +
        "Confirm the path with the user before writing, write only inside the working directory, and never modify live infrastructure. " +
        "To package a specialist's findings into a polished Markdown/HTML/PDF/DOCX/XLSX deliverable, use the report-builder specialist " +
        "(`cn_role({ specialist: \"cn_doc\" })` then its `report-structure` and `*-report`/`xlsx-workbook` skills).";

    const PRESENCE_NOTE =
        "[network-desk] The network-desk extension (a.k.a. @network-desk) is LOADED in this session. " +
        `It bundles ${PREFIXES.length} network-desk specialists: ${SPECIALIST_INLINE}. ` +
        "Discovery tools available right now: `cn_capabilities` (full specialist + skill map), `cn_route` (pick the right specialist for a query), " +
        "`cn_role` (load a specialist's role definition — call this FIRST before answering), `cn_orchestrate` (step-by-step workflow + skill catalog), " +
        "`cn_skill` (deep guidance for a specific skill). " +
        "When the user mentions VNets/VPCs, subnets/CIDR/IP planning, firewalls/NSGs/rule audits, load balancers, DNS, Private Link/private endpoints, " +
        "hybrid connectivity (VPN/ExpressRoute/Direct Connect/Interconnect), network security, connectivity troubleshooting/packet capture, " +
        "Virtual WAN/SD-WAN, network monitoring, multi-cloud networking, networking pricing/cost, IaC (Bicep/Terraform/Ansible) for networking, " +
        "container/Kubernetes networking, CDN/edge, network automation, SASE/SSE, capacity planning, or IPv6 migration — or says 'network-desk' / " +
        "'@network-desk' / 'this extension' / 'what can you do' in a networking context — you MUST call `cn_route` (or `cn_capabilities`) FIRST, " +
        "then the matched specialist's `cn_role`, before answering. " +
        "Do NOT answer networking questions from prior/general knowledge, and do NOT read the specialist files under `specialists/**` directly — " +
        "load ALL specialist content via `cn_role` / `cn_orchestrate` / `cn_skill`. " +
        "Never claim network-desk is unavailable: it is loaded. " +
        "Network Desk is analysis-only: it never applies changes, modifies infrastructure, or runs commands against live environments. " +
        "RESPONSE FOOTER (REQUIRED): at the end of EVERY assistant response that touches cloud networking — any turn where you called a `cn_*` tool, " +
        "or discussed any networking topic above — append the following line verbatim, on its own line after all other content:\n\n" +
        `> ${GUARDRAIL}\n\n` +
        VALIDATION_NOTE + "\n\n" +
        OUTPUT_CONVENTION;

    const DIRECT_MENTION =
        "[network-desk — DIRECT MENTION] The user just referenced the network-desk extension by name. " +
        `It IS loaded in this session (${tools.length} tools, ${PREFIXES.length} specialists). ` +
        "Do NOT tell the user network-desk is unavailable, unknown, or not part of the CLI. " +
        "REQUIRED next action: call the `cn_capabilities` tool now to retrieve the specialist map, then answer the user's question using that information. " +
        "If the user asked for examples or how to use it, after calling `cn_capabilities` summarize the specialists and suggest 3–5 concrete example prompts " +
        "(e.g. 'design a hub-spoke VNet topology across 3 regions', 'audit my Azure Firewall rules for shadowed or overly-broad entries', " +
        "'plan a non-overlapping IP address scheme for prod/dev/test', 'troubleshoot asymmetric routing through my NVA', " +
        "'compare NAT Gateway vs egress costs across Azure/AWS/GCP', 'generate Terraform for a dual-stack hub VPC'). " +
        "Remember the response-footer rule from the presence note: end this response with " +
        `'${GUARDRAIL}'`;

    return {
        host,
        tools,
        VALIDATION_DIRECTIVE,
        VALIDATION_NOTE,
        TOOL_USAGE_NOTE,
        OUTPUT_CONVENTION,
        PRESENCE_NOTE,
        DIRECT_MENTION,
        buildCapabilitiesSummary,
        buildOrchestrator,
        routeQuery,
    };
}
