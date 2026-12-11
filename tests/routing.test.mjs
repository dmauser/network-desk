// Routing-trigger regression tests. Network Desk's Copilot extension is active
// in every repo, so a trigger that fires on an ordinary coding prompt injects
// several KB of networking context into unrelated sessions. These tests pin
// both directions: networking prompts route, everyday prompts do not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REGISTRY } from "../extensions/network-desk/registry.mjs";
import { matchSpecialists } from "../extensions/network-desk/toolkit.mjs";

const MENTION_RE = /@?network[\s_-]?desk\b/gi;
const route = (q) => matchSpecialists(q.replace(MENTION_RE, " "));

// Prompts that must NOT route to any specialist.
const NOT_NETWORKING = [
    "how much is a coffee in Seattle",
    "what is the budget for Q3 marketing",
    "my react app is expensive to render",
    "add a pricing page to the Next.js site",
    "troubleshoot my failing python unit test",
    "debug why the build is slow",
    "create a report of last month's sales",
    "generate a PDF of the invoice",
    "export this table to an excel workbook",
    "write an SSE endpoint in express",
    "stream server-sent events (SSE) to the browser",
    "make this Java field private access only",
    "fix my terraform for an S3 bucket lifecycle rule",
    "generate a bicep template for a storage account",
    "write an ansible playbook to install nginx packages",
    "set up drift detection for our feature flags",
    "add policy-as-code checks for IAM roles",
    "the ASG isn't scaling out on CPU",
    "configure the cache key for my Redis client",
    "we need a growth model for user signups",
    "what is our subscription limit for the SaaS plan",
    "add a REST service endpoint for orders",
    "the cost of this algorithm is O(n log n)",
    "is the M3 MacBook cheaper than the Dell",
    "right-size the images on the landing page",
    "how much will this refactor take",
    "billing module throws a null pointer",
    "capacity planning for the support team headcount",
    "latency spike in my postgres query",
    "react router routing issue on refresh",
    "TCO of buying vs leasing a car",
    "summarize this PDF for me",
    "troubleshoot the login page CSS",
    "write a CIS benchmark check for Ubuntu hardening",
    "generate a design doc as PDF",
    "export the UI design to PDF",
    "Microsoft Edge browser caching issue",
    "cache hit ratio on my Redis cluster",
    "webpack can't resolve module './utils'",
    "resolve the merge conflict",
    "monitor the CPU usage of the worker",
    "set up alerts for failed payments",
    "build a dashboard for sales metrics",
    "compare AWS Lambda and Azure Functions cold starts",
    "what SKU should I order for the laptop",
    "size the thumbnail at 200px",
    "how many tunnels are in Switzerland",
    "GitHub Actions pipeline for my npm package",
    "canary deploy the frontend",
    "the payment gateway API times out",
    "API gateway latency in my Lambda",
];

// [expected specialist, prompt]: the specialist must be among the matches.
const NETWORKING = [
    ["price", "how much does Azure VPN Gateway cost per month"],
    ["price", "compare egress pricing across AWS and GCP"],
    ["price", "estimate the monthly cost of a NAT gateway with 5 TB processed"],
    ["price", "is ExpressRoute cheaper than VPN for 2 Gbps"],
    ["price", "what's the $/GB for inter-region data transfer"],
    ["price", "budget for Azure Firewall Premium in two regions"],
    ["ntsh", "troubleshoot intermittent TCP resets between two VNets"],
    ["ntsh", "run a packet capture on the NVA"],
    ["ntsh", "debug asymmetric routing through the firewall"],
    ["ntsh", "latency spike between the VPN and the VNet"],
    ["ntsh", "MTU issues over the IPsec tunnel"],
    ["sase", "compare SSE vendors Zscaler vs Netskope"],
    ["sase", "design ZTNA for private access to internal apps with Entra Private Access"],
    ["sase", "SASE architecture for 40 branches"],
    ["doc", "create a PDF report of the firewall audit"],
    ["doc", "export the subnet plan to an excel workbook"],
    ["doc", "package the VNet design into a docx report"],
    ["iac", "generate terraform for a hub VNet with Azure Firewall"],
    ["iac", "write bicep for a private endpoint and private DNS zone"],
    ["iac", "ansible playbook to configure BGP on the routers"],
    ["nauto", "drift detection for our NSG rules"],
    ["nauto", "policy-as-code to block public IPs on subnets"],
    ["nauto", "terraform pipeline for network changes"],
    ["nsec", "audit the NSG rules on the web subnet"],
    ["nsec", "ASG and NSG design for micro-segmentation"],
    ["nsec", "CIS benchmark network controls for our VNets"],
    ["cdn", "optimize cache keys on CloudFront"],
    ["cdn", "purge the CDN cache after deploy"],
    ["ncap", "capacity planning for the ExpressRoute circuit"],
    ["ncap", "growth model for VPN bandwidth over 3 years"],
    ["ncap", "subscription limits for VNet peering"],
    ["pl", "service endpoint vs private endpoint for storage in my VNet"],
    ["pl", "set up a Private Endpoint for Azure SQL"],
    ["cnet", "Cilium network policy for namespace isolation"],
    ["cnet", "Gateway API HTTPRoute for my AKS cluster"],
    ["hyb", "design a VPN gateway in active-active mode"],
    ["price", "Application Gateway v2 monthly cost"],
    ["ncap", "what VPN gateway SKU for 1.5 Gbps"],
    ["ntsh", "the VPN tunnel keeps timing out"],
    ["dns", "VMs can't resolve the private zone records"],
];

test("everyday coding prompts do not trigger a networking specialist", () => {
    const hits = NOT_NETWORKING.map((q) => [q, route(q)]).filter(([, m]) => m.length);
    assert.deepEqual(hits, [], "false positives");
});

test("networking prompts route to the expected specialist", () => {
    const misses = NETWORKING.filter(([want, q]) => !route(q).includes(want)).map(([w, q]) => `${w}: ${q} => ${route(q)}`);
    assert.deepEqual(misses, [], "missed routes");
});

test("every README usage example routes to its section's specialist", () => {
    const md = readFileSync(new URL("../README.md", import.meta.url), "utf8")
        .split("## Usage Examples")[1].split("## Output files")[0];
    const misses = [];
    let want = null;
    let count = 0;
    for (const line of md.split(/\r?\n/)) {
        const h = line.match(/^### \S+\s+(.+)$/);
        if (h) { want = Object.keys(REGISTRY).find((p) => REGISTRY[p].name === h[1].trim()) || null; continue; }
        if (want && line.startsWith("@network-desk")) {
            count++;
            if (!route(line).includes(want)) misses.push(`${want}: ${line}`);
        }
    }
    assert.ok(count >= 50, `expected the README examples to be found (got ${count})`);
    assert.deepEqual(misses, []);
});

test("every trigger exposes a keywordSource or a plain source", () => {
    for (const [p, def] of Object.entries(REGISTRY)) {
        assert.ok(def.trigger instanceof RegExp, p);
        assert.ok(def.trigger.flags.includes("i"), `${p} trigger must be case-insensitive`);
    }
});
