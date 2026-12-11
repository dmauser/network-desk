# Privacy

_Last updated: 2026-12-11 · Applies to: `@dmauser/network-desk` — the **Network Desk** Copilot CLI extension, Copilot CLI plugin, and Claude Code plugin_

## Summary (TL;DR)

Network Desk is a **local, read-only** add-on for GitHub Copilot CLI and Claude Code. It does **not** collect
telemetry, does **not** track usage, and does **not** transmit your prompts, code, or
generated files anywhere.

The Copilot extension makes **exactly one** outbound network request: a once-per-24-hours version
check against the project's public GitHub manifest. You can turn this off with a single
environment variable. The Claude plugin makes **none**. Everything else happens entirely on your machine.

In this document, "the extension" means Network Desk's own code in any of its forms, unless a
section names one form.

---

## What data the extension accesses

- **Your prompt text**, locally and in-memory only, to decide which networking specialist
  should handle a request. This is done with simple keyword/regex matching inside the
  `onUserPromptSubmitted` hook. The result is a short routing hint that is fed back into the
  **same local Copilot session** — it is never sent off your machine by the extension.
- **Bundled specialist content** (Markdown role and skill files shipped with the extension),
  read from local disk and returned to the Copilot session when you engage a specialist.
- **The current working directory**, only when you (or the agent on your behalf) explicitly
  save a generated artifact — see [Files written locally](#files-written-locally).

## Claude Code plugin

The Claude plugin runs a small MCP server (`runtime/mcp-server.mjs`) as a local child process of
Claude Code, talking to it over stdin/stdout only. It:

- reads only the bundled specialist files and returns them to the local Claude session when a `cn_*`
  tool is called;
- does **not** read your prompt text (there is no prompt hook; Claude decides when to call the tools);
- makes **no** network requests (no update check) and writes **no** files of its own;
- has no npm dependencies, only Node.js built-in modules.

Plugin installation and updates are fetched by Claude Code from the GitHub marketplace
(`dmauser/network-desk`) when **you** run `/plugin marketplace add` / `/plugin install` / update.

## What leaves your machine

**Copilot extension:** a single outbound request, used only to tell you when a newer version is available:

- **Request:** `GET https://raw.githubusercontent.com/dmauser/network-desk/master/package.json`
- **Frequency:** at most once every 24 hours, triggered at session start.
- **Payload:** none. No request body and no query parameters are sent.
- **Headers:** only a static `user-agent: network-desk-extension`.
- **Behavior:** non-blocking, 4-second timeout, and wrapped so any failure is silent — it
  never blocks or crashes your session.

As with **any** HTTPS request, GitHub (the host of `raw.githubusercontent.com`) necessarily
receives the network-level metadata inherent to the connection, such as your IP address. The
extension itself adds **no** identifying information beyond the static user-agent above.

> **Note:** This is the only request the **extension** makes. Separately, if you opt in to a
> documentation MCP server, the **host CLI** (Copilot CLI or Claude Code, not the extension) may send doc-search
> queries to that provider — see [Documentation MCP servers](#documentation-mcp-servers-optional).

## What the extension does NOT do

- ❌ No telemetry, analytics, or usage tracking.
- ❌ No transmission of your prompts, conversation, code, or generated files.
- ❌ No collection or sale of personal data.
- ❌ No accounts, no API keys, no credentials required or stored **by the extension**. (A
  documentation MCP server you optionally configure may need its own credentials — for
  example the GCP docs MCP uses a GCP API key — but those are configured and stored by the
  host CLI (Copilot CLI or Claude Code), not by this extension. See [Documentation MCP servers](#documentation-mcp-servers-optional).)
- ❌ No external runtime dependencies — the Copilot extension uses only the GitHub Copilot SDK and
  Node.js built-in modules, and the Claude plugin's MCP server uses only Node.js built-ins, which keeps the supply-chain surface minimal.
- ❌ No changes to your cloud infrastructure. All tools are read-only and deliver analysis
  (Markdown guidance) only.

## Files written locally

These files stay on your machine and are **never transmitted** (the first two apply to the Copilot
extension only):

- `.install-meta.json` (in the install directory) — records the installed version, install
  type, install timestamp, and source. Created by the installer.
- `.update-check.json` (in the install directory) — records the last update-check timestamp
  and the latest/installed versions, used to throttle the 24-hour check.
- **Generated artifacts** you ask a specialist to produce (diagrams, reports, configs) are
  written only inside your current working directory, under
  `network-desk/<specialist>/{diagrams,reports,configs}/`, and only when you request them.

## Documentation MCP servers (optional)

To improve accuracy, Network Desk follows a **validation-first** policy: its specialists are
instructed to verify cloud facts (specs, limits, SKUs, regional availability) against each
cloud's **official documentation MCP server** before answering. This is **directive-only** —
the extension emits guidance text recommending these servers; it does **not** install,
configure, or call any MCP server itself, and it never edits your MCP configuration.

- **Configuration is yours and opt-in.** Nothing happens unless **you** add a server with the
  host CLI (`copilot mcp add …` or `claude mcp add …`). The extension only suggests the command.
- **Who sends the request.** When a configured docs MCP server is queried, it is the
  **host CLI** (Copilot CLI or Claude Code) — not this extension — that sends the request. Such a query may include
  the relevant search terms from your prompt so the server can return matching documentation.
- **Where it goes & whose terms apply.** Each server is operated by its respective provider and
  governed by that provider's terms:
  - **Azure** — Microsoft Learn MCP (`microsoft-learn`, hosted HTTP at `learn.microsoft.com`)
  - **AWS** — AWS Documentation MCP (`aws-docs`, run **locally** via `uvx`)
  - **GCP** — a docs MCP server **you** choose (`gcp-docs`); some options (e.g. Google's
    Developer Knowledge API) require **your own GCP API key**, supplied through the host CLI.
- **No extension involvement in credentials.** Any API key or credential a docs MCP server
  needs is configured and stored by the host CLI, not by Network Desk.

If a cloud's docs MCP server is **not** configured, the extension does not send anything extra
— it simply labels affected answers as unverified.

## Controls and opt-out

- **Disable the update check entirely:** set the environment variable
  `NETWORK_DESK_NO_UPDATE_CHECK=1`. With this set, the extension makes **no** outbound
  network requests at all.
- **Uninstall:** run `network-desk uninstall` (or remove the extension directory) to remove
  the extension and its local state files. Remove the plugins with `network-desk uninstall --plugin`
  (Copilot) or `network-desk uninstall --claude` (Claude).

## Relationship to the host (GitHub Copilot CLI or Claude Code)

Network Desk runs **inside** a host: GitHub Copilot CLI or Claude Code. The host — not Network
Desk — is responsible for sending your conversation to the underlying AI model and operates under
**its own privacy terms**. This document covers only the behavior of Network Desk itself.

For how Copilot handles your data, see:

- GitHub Privacy Statement — <https://docs.github.com/site-policy/privacy-policies/github-privacy-statement>
- GitHub Copilot Trust Center — <https://resources.github.com/copilot-trust-center/>

For how Claude Code handles your data, see:

- Anthropic Privacy Policy — <https://www.anthropic.com/legal/privacy>
- Claude Code data usage — <https://docs.claude.com/en/docs/claude-code/data-usage>

## Changes to this policy

Material changes to data handling will be reflected in this file and noted in
[`CHANGELOG.md`](CHANGELOG.md). The "Last updated" date above tracks the latest revision.

## Contact

Questions or concerns? Open an issue at
<https://github.com/dmauser/network-desk/issues>.
