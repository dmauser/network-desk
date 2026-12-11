#!/usr/bin/env node
// network-desk MCP server (Claude Code / Claude Desktop plugin)
//
// Zero-dependency stdio Model Context Protocol server exposing the same five
// parameterized tools as the Copilot CLI extension (cn_capabilities, cn_route,
// cn_role, cn_orchestrate, cn_skill). Tool logic lives in ./toolkit.mjs; this
// file is only a transport adapter — the MCP counterpart of ./extension.mjs.
//
// Transport: newline-delimited JSON-RPC 2.0 over stdin/stdout.
// stdout is reserved for protocol messages — all diagnostics go to stderr.

import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createToolkit, HERE, PREFIXES, GUARDRAIL } from "./toolkit.mjs";

const toolkit = createToolkit({ host: "claude" });
const { tools } = toolkit;

const VERSION = (() => {
    // runtime/package.json in the built plugin; repo package.json in a checkout.
    for (const p of [join(HERE, "package.json"), join(HERE, "..", "..", "package.json")]) {
        try {
            const v = JSON.parse(readFileSync(p, "utf8")).version;
            if (v) return v;
        } catch {
            /* try next */
        }
    }
    return "0.0.0";
})();

const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

// Server-level instructions: the MCP equivalent of the Copilot extension's
// session-start presence note, plus host-adaptation notes for Claude.
export const INSTRUCTIONS = [
    `network-desk: ${PREFIXES.length} cloud-networking specialists (Azure, AWS, GCP, 14 firewall vendors), ${tools.length} tools.`,
    toolkit.PRESENCE_NOTE,
    "Host adaptation (Claude): the specialist prompts were first written for GitHub Copilot CLI. " +
        "(1) Wherever a specialist or skill says `ask_user`, use your structured question tool if you have one " +
        "(e.g. AskUserQuestion), otherwise ask concisely in chat. " +
        "(2) `web_search` / `web_fetch` / `view` / `create` / `edit` / `bash` / `powershell` mean your own equivalent tools. " +
        "(3) Only write files if you have filesystem tools and the user agreed; otherwise answer inline. " +
        "(4) Docs-MCP tools appear under names like `mcp__microsoft-learn__microsoft_docs_search` once the user adds them " +
        "with the `claude mcp add` commands above. " +
        "(5) Show users friendly specialist names, never raw tool ids. " +
        `(6) Always end networking answers with: "${GUARDRAIL}"`,
].join("\n\n");

// Normalize a toolkit handler result into an MCP CallToolResult.
export function toCallToolResult(result) {
    if (result && typeof result === "object" && "textResultForLlm" in result) {
        return {
            content: [{ type: "text", text: String(result.textResultForLlm) }],
            isError: result.resultType === "failure",
        };
    }
    const text = typeof result === "string" ? result : result === undefined ? "" : JSON.stringify(result, null, 2);
    return { content: [{ type: "text", text }] };
}

const byName = new Map(tools.map((t) => [t.name, t]));

const toolList = tools.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.parameters && t.parameters.type === "object" ? t.parameters : { type: "object", properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
}));

export async function handleMessage(msg) {
    const { id, method, params } = msg || {};
    const isRequest = id !== undefined && id !== null;
    const reply = (result) => (isRequest ? { jsonrpc: "2.0", id, result } : null);
    const fail = (code, message) => (isRequest ? { jsonrpc: "2.0", id, error: { code, message } } : null);

    switch (method) {
        case "initialize": {
            const requested = params?.protocolVersion;
            const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
                ? requested
                : SUPPORTED_PROTOCOL_VERSIONS[0];
            return reply({
                protocolVersion,
                capabilities: { tools: { listChanged: false } },
                serverInfo: { name: "network-desk", title: "Network Desk", version: VERSION },
                instructions: INSTRUCTIONS,
            });
        }
        case "ping":
            return reply({});
        case "tools/list":
            return reply({ tools: toolList });
        case "tools/call": {
            const t = byName.get(params?.name);
            if (!t) return fail(-32602, `Unknown tool: ${params?.name}`);
            try {
                return reply(toCallToolResult(await t.handler(params?.arguments ?? {})));
            } catch (err) {
                return reply({ content: [{ type: "text", text: `network-desk tool error: ${err?.message ?? err}` }], isError: true });
            }
        }
        case "resources/list":
            return reply({ resources: [] });
        case "prompts/list":
            return reply({ prompts: [] });
        default:
            if (typeof method === "string" && method.startsWith("notifications/")) return null;
            return fail(-32601, `Method not found: ${method}`);
    }
}

function send(obj) {
    if (obj) process.stdout.write(JSON.stringify(obj) + "\n");
}

const isMain = !!process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (isMain) {
    const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
    const inflight = new Set();
    const handleLine = async (line) => {
        if (!line.trim()) return;
        let msg;
        try {
            msg = JSON.parse(line);
        } catch {
            send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
            return;
        }
        if (Array.isArray(msg)) {
            const out = (await Promise.all(msg.map(handleMessage))).filter(Boolean);
            if (out.length) send(out);
        } else {
            send(await handleMessage(msg));
        }
    };
    rl.on("line", (line) => {
        const p = handleLine(line).finally(() => inflight.delete(p));
        inflight.add(p);
    });
    // Drain in-flight requests before exiting when the client closes stdin.
    rl.on("close", async () => {
        await Promise.allSettled([...inflight]);
        process.exit(0);
    });
    process.stderr.write(`[network-desk] MCP server v${VERSION} ready — ${PREFIXES.length} specialists, ${tools.length} tools\n`);
}
