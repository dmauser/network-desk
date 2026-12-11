// End-to-end tests for the Claude plugin's stdio MCP server.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(new URL("../extensions/network-desk/mcp-server.mjs", import.meta.url));

function session(messages) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [SERVER], { stdio: ["pipe", "pipe", "pipe"] });
        let out = "";
        child.stdout.on("data", (c) => (out += c));
        child.on("error", reject);
        child.on("close", () => resolve(out.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l))));
        child.stdin.end(messages.map((m) => JSON.stringify(m)).join("\n") + "\n");
    });
}

test("MCP handshake, tools/list and tools/call over stdio", async () => {
    const replies = await session([
        { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } },
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { jsonrpc: "2.0", id: 2, method: "tools/list" },
        { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "cn_capabilities", arguments: {} } },
        { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "cn_role", arguments: { specialist: "nope" } } },
        { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "not_a_tool", arguments: {} } },
        { jsonrpc: "2.0", id: 6, method: "bogus/method" },
    ]);
    const byId = Object.fromEntries(replies.map((r) => [r.id, r]));
    assert.equal(replies.length, 6, "notifications get no reply");

    assert.equal(byId[1].result.protocolVersion, "2025-06-18");
    assert.equal(byId[1].result.serverInfo.name, "network-desk");
    assert.match(byId[1].result.instructions, /claude mcp add/);

    assert.equal(byId[2].result.tools.length, 5);
    for (const t of byId[2].result.tools) {
        assert.equal(t.inputSchema.type, "object");
        assert.equal(t.annotations.readOnlyHint, true);
    }

    assert.match(byId[3].result.content[0].text, /20 networking specialists/);
    assert.equal(byId[4].result.isError, true);
    assert.equal(byId[5].error.code, -32602);
    assert.equal(byId[6].error.code, -32601);
});

test("unsupported protocol version falls back to the newest supported", async () => {
    const [r] = await session([{ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } }]);
    assert.equal(r.result.protocolVersion, "2025-06-18");
});
