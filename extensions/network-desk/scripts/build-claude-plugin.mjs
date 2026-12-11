#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────────
// Network Desk — Claude plugin generator (Claude Code / Claude Desktop)
//
// Builds plugins/network-desk-claude/ from the single source of truth:
//   extensions/network-desk/   → runtime/  (minus the Copilot-only extension.mjs
//                                           and these build scripts)
//   REGISTRY (registry.mjs)    → skills/ask/SKILL.md (router skill, /network-desk:ask)
//   package.json               → .claude-plugin/plugin.json (version etc.)
// plus .mcp.json (launches runtime/mcp-server.mjs on node) and the repo-root
// Claude marketplace manifest .claude-plugin/marketplace.json.
//
// The plugin lives in its own folder (not the repo root) because claude.ai's
// marketplace sync rejects "source": "./", and separately from the Copilot
// plugin (plugins/network-desk/) whose manifest lives in .github/plugin/.
//
// Usage:
//   node extensions/network-desk/scripts/build-claude-plugin.mjs           # build
//   node extensions/network-desk/scripts/build-claude-plugin.mjs --check   # exit 1 if stale
// ─────────────────────────────────────────────────────────────────────────

import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { REGISTRY, buildValidationNote } from "../registry.mjs";

const EXT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = resolve(EXT_ROOT, "..", "..");
const PLUGIN_ID = "network-desk";
// Claude namespaces plugin skills as /<plugin>:<skill>. Naming the router skill
// after the plugin produced the redundant "/network-desk:network-desk".
const ROUTER_SKILL = "ask";
const OUT_REL = `plugins/${PLUGIN_ID}-claude`;
const OUT = join(REPO, ...OUT_REL.split("/"));
const MARKETPLACE = join(REPO, ".claude-plugin", "marketplace.json");
const pkg = JSON.parse(readFileSync(join(REPO, "package.json"), "utf8"));
const PREFIXES = Object.keys(REGISTRY);
const GUARDRAIL = "Analysis only — verify against vendor documentation before applying.";

// Runtime = the extension folder minus Copilot-only and dev-only content.
const EXCLUDE_NAMES = new Set([
    "extension.mjs", "scripts", "node_modules", "__pycache__", ".pytest_cache",
    ".install-meta.json", ".update-check.json", "package.json",
]);

const toPosix = (p) => p.split(sep).join("/");

function listFiles(dir, base = dir, out = []) {
    for (const name of readdirSync(dir).sort()) {
        if (EXCLUDE_NAMES.has(name) || name.endsWith(".pyc")) continue;
        const p = join(dir, name);
        if (statSync(p).isDirectory()) listFiles(p, base, out);
        else out.push(toPosix(relative(base, p)));
    }
    return out;
}

const json = (obj) => Buffer.from(JSON.stringify(obj, null, 2) + "\n");
const oneLine = (s) => String(s).replace(/\s+/g, " ").replace(/"/g, "'").trim();

const DESCRIPTION =
    `Your cloud networking AI team — ${PREFIXES.length} specialists across Azure, AWS, GCP and 14 firewall ` +
    "vendors (VNet/VPC design, firewall, load balancing, DNS, Private Link, hybrid/VPN/ExpressRoute, security, " +
    "troubleshooting, vWAN/SD-WAN, monitoring, multi-cloud, pricing, IaC, containers, CDN, automation, SASE/SSE, " +
    "capacity, IPv6, reporting). Analysis only.";

function pluginManifest() {
    return {
        name: PLUGIN_ID,
        description: DESCRIPTION,
        version: pkg.version,
        author: { name: pkg.author || "dmauser" },
        homepage: "https://github.com/dmauser/network-desk",
        repository: "https://github.com/dmauser/network-desk",
        license: pkg.license || "MIT",
        keywords: ["networking", "cloud-networking", "azure", "aws", "gcp", "firewall", "vnet", "vpn", "dns", "load-balancer"],
    };
}

function marketplaceManifest() {
    return {
        name: PLUGIN_ID,
        owner: { name: pkg.author || "dmauser" },
        metadata: { description: "Network Desk — cloud networking specialist team for Claude" },
        plugins: [
            {
                name: PLUGIN_ID,
                source: `./${OUT_REL}`,
                description: DESCRIPTION,
                version: pkg.version,
            },
        ],
    };
}

function routerSkill() {
    const domains = PREFIXES.map((p) => REGISTRY[p].domain).join(", ");
    const desc =
        "Use for ANY cloud-networking task — VNet/VPC and subnet/CIDR design, hub-spoke and peering, firewalls " +
        "(Azure Firewall, AWS NFW, Palo Alto, FortiGate, Check Point, Cisco, Juniper, Zscaler and more), NSGs/security " +
        "groups, load balancers / App Gateway / Front Door, DNS, Private Link / private endpoints, VPN / ExpressRoute / " +
        "Direct Connect / BGP, network troubleshooting / packet capture / MTU / NAT, Virtual WAN / SD-WAN, network " +
        "monitoring / flow logs, multi-cloud networking, network pricing / egress cost, Bicep / Terraform / Ansible for " +
        "networking, Kubernetes / container networking, CDN / edge, network automation / GitOps, SASE / SSE / ZTNA, " +
        "capacity planning, IPv6, or packaging network findings into reports. Routes to the right Network Desk " +
        "specialist via the network-desk MCP tools.";

    const rows = PREFIXES.map((p) => {
        const s = REGISTRY[p];
        return `| ${s.icon} ${s.name} | \`cn_${p}\` | ${s.summary} |`;
    }).join("\n");

    return `---
name: ${ROUTER_SKILL}
description: "${oneLine(desc)}"
---

# Network Desk router

Network Desk is a team of ${PREFIXES.length} cloud-networking specialists (${domains}) served by the
\`network-desk\` MCP server bundled with this plugin. The specialist roles and deep skill guides live behind
its tools — do not answer cloud-networking questions from memory when a specialist covers the topic.

## How to use it

1. **Route.** Call \`cn_route\` with the user's request (or \`cn_capabilities\` when the user asks what Network
   Desk can do — render its table as given).
2. **Load the specialist.** Call \`cn_role\` with \`{ "specialist": "cn_<prefix>" }\` FIRST, then \`cn_orchestrate\`
   with the same value for the workflow and skill catalog.
3. **Load skills.** Call \`cn_skill\` with \`{ "specialist": "cn_<prefix>", "skill": "<skill-name>" }\` for each
   relevant skill. Names like \`cn_vnet_role\` or \`cn_vnet_skill_address_planner\` in the docs are references,
   not tools — always pass the specialist and skill as arguments.
4. **Multi-domain requests.** Sequence specialists (e.g. design with \`cn_vnet\`, then price with \`cn_price\`).
   For a polished deliverable, do the analysis first, then package it with the report builder (\`cn_doc\`).
5. **Never read the specialist files directly** — load all content through the tools.

## Specialists

| Specialist | \`specialist\` value | Covers |
| --- | --- | --- |
${rows}

## Validation

${buildValidationNote("claude")}

## Guardrails

- Analysis only: produce designs, configs, IaC and analysis for human review. Never apply changes to live
  infrastructure, run deployments, or execute commands against production networks.
- Save generated files only with the user's agreement, under \`network-desk/<specialist>/{diagrams,reports,configs}/\`
  in the working directory.
- Show users friendly specialist names, not raw tool ids.
- If the \`cn_*\` tools are not available, tell the user the Network Desk MCP server did not start (Node.js 18+
  must be on PATH) rather than improvising.
- End every networking answer with: *${GUARDRAIL}*
`;
}

function readme() {
    return `# Network Desk — Claude plugin (generated)

This folder is generated by \`node bin/cli.mjs plugin build\`
(\`extensions/network-desk/scripts/build-claude-plugin.mjs\`) from \`extensions/network-desk/\`.
Do not edit it by hand; edit the sources and rebuild.

Install in Claude Code:

\`\`\`
/plugin marketplace add dmauser/network-desk
/plugin install network-desk@network-desk
\`\`\`

Requires Node.js 18+ on PATH (the bundled MCP server has no npm dependencies).

*${GUARDRAIL}*
`;
}

// Expected plugin contents: relative POSIX path → Buffer.
function expected() {
    const files = new Map();
    for (const rel of listFiles(EXT_ROOT)) files.set(`runtime/${rel}`, readFileSync(join(EXT_ROOT, ...rel.split("/"))));
    files.set("runtime/package.json", json({ name: "network-desk-runtime", private: true, type: "module", version: pkg.version }));
    files.set(".claude-plugin/plugin.json", json(pluginManifest()));
    files.set(".mcp.json", json({
        mcpServers: { [PLUGIN_ID]: { command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/runtime/mcp-server.mjs"] } },
    }));
    files.set(`skills/${ROUTER_SKILL}/SKILL.md`, Buffer.from(routerSkill()));
    files.set("README.md", Buffer.from(readme()));
    return files;
}

const norm = (b) => b.toString("utf8").replace(/\r\n/g, "\n");

function diff(files) {
    const problems = [];
    const actual = existsSync(OUT) ? new Set(listFilesRaw(OUT)) : new Set();
    for (const [rel, buf] of files) {
        const p = join(OUT, ...rel.split("/"));
        if (!existsSync(p)) problems.push(`missing: ${rel}`);
        else if (norm(readFileSync(p)) !== norm(buf)) problems.push(`stale: ${rel}`);
        actual.delete(rel);
    }
    for (const rel of actual) problems.push(`extra: ${rel}`);
    const mk = existsSync(MARKETPLACE) ? norm(readFileSync(MARKETPLACE)) : null;
    if (mk !== norm(json(marketplaceManifest()))) problems.push("stale: .claude-plugin/marketplace.json");
    return problems;
}

// Unfiltered listing of the generated folder (to detect extra files).
function listFilesRaw(dir, base = dir, out = []) {
    for (const name of readdirSync(dir).sort()) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) listFilesRaw(p, base, out);
        else out.push(toPosix(relative(base, p)));
    }
    return out;
}

const files = expected();

if (process.argv.includes("--check")) {
    const problems = diff(files);
    if (problems.length) {
        console.error(`${OUT_REL} is out of date — run \`node bin/cli.mjs plugin build\`:\n  ${problems.join("\n  ")}`);
        process.exit(1);
    }
    console.log(`✓ ${OUT_REL} is up to date (${files.size} files).`);
} else {
    rmSync(OUT, { recursive: true, force: true });
    for (const [rel, buf] of files) {
        const p = join(OUT, ...rel.split("/"));
        mkdirSync(dirname(p), { recursive: true });
        writeFileSync(p, buf);
    }
    mkdirSync(dirname(MARKETPLACE), { recursive: true });
    writeFileSync(MARKETPLACE, json(marketplaceManifest()));
    console.log(`✓ Built ${OUT_REL} (${files.size} files, v${pkg.version}) and .claude-plugin/marketplace.json`);
}
