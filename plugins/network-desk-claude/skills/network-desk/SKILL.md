---
name: network-desk
description: "Use for ANY cloud-networking task — VNet/VPC and subnet/CIDR design, hub-spoke and peering, firewalls (Azure Firewall, AWS NFW, Palo Alto, FortiGate, Check Point, Cisco, Juniper, Zscaler and more), NSGs/security groups, load balancers / App Gateway / Front Door, DNS, Private Link / private endpoints, VPN / ExpressRoute / Direct Connect / BGP, network troubleshooting / packet capture / MTU / NAT, Virtual WAN / SD-WAN, network monitoring / flow logs, multi-cloud networking, network pricing / egress cost, Bicep / Terraform / Ansible for networking, Kubernetes / container networking, CDN / edge, network automation / GitOps, SASE / SSE / ZTNA, capacity planning, IPv6, or packaging network findings into reports. Routes to the right Network Desk specialist via the network-desk MCP tools."
---

# Network Desk router

Network Desk is a team of 20 cloud-networking specialists (VNet/Subnet Architecture, Firewall Engineering, Load Balancing, DNS, Private Link / Endpoints, Hybrid Connectivity, Network Security, Network Troubleshooting, Virtual WAN / SD-WAN, Network Monitoring, Multi-Cloud Networking, Network Pricing, IaC Generator, Container Networking, CDN & Edge Networking, Network Automation & GitOps, SASE / SSE, Network Capacity Planning, IPv6 Migration, Documentation & Reporting) served by the
`network-desk` MCP server bundled with this plugin. The specialist roles and deep skill guides live behind
its tools — do not answer cloud-networking questions from memory when a specialist covers the topic.

## How to use it

1. **Route.** Call `cn_route` with the user's request (or `cn_capabilities` when the user asks what Network
   Desk can do — render its table as given).
2. **Load the specialist.** Call `cn_role` with `{ "specialist": "cn_<prefix>" }` FIRST, then `cn_orchestrate`
   with the same value for the workflow and skill catalog.
3. **Load skills.** Call `cn_skill` with `{ "specialist": "cn_<prefix>", "skill": "<skill-name>" }` for each
   relevant skill. Names like `cn_vnet_role` or `cn_vnet_skill_address_planner` in the docs are references,
   not tools — always pass the specialist and skill as arguments.
4. **Multi-domain requests.** Sequence specialists (e.g. design with `cn_vnet`, then price with `cn_price`).
   For a polished deliverable, do the analysis first, then package it with the report builder (`cn_doc`).
5. **Never read the specialist files directly** — load all content through the tools.

## Specialists

| Specialist | `specialist` value | Covers |
| --- | --- | --- |
| 🏗️ VNet/Subnet Architect | `cn_vnet` | CIDR/IP planning, hub-spoke, peering, subnet math, topology diagrams (ASCII console default; Mermaid/Excalidraw/draw.io on request) |
| 🔥 Firewall Engineer | `cn_fw` | Rule audits, policy design/test, vendor migration, config gen, HA, log analysis (14 vendors) |
| ⚖️ Load Balancer | `cn_lb` | L4/L7 selection, health probes, TLS offload/certs, WAF rules, routing, troubleshooting |
| 🌐 DNS Specialist | `cn_dns` | Zone/resolver design, DNSSEC, record audits, migrations, resolution debugging |
| 🔒 Private Link Engineer | `cn_pl` | Endpoint design, private DNS integration, service exposure, security review |
| 🔗 Hybrid Connectivity | `cn_hyb` | VPN, ExpressRoute/Direct Connect, BGP, bandwidth, failover/redundancy |
| 🛡️ Network Security | `cn_nsec` | NSG/SG audits, segmentation, Zero Trust, WAF, DDoS, compliance (CIS/NIST/PCI) |
| 🔧 Network Troubleshooter | `cn_ntsh` | Connectivity tests, packet capture, PCAP analysis, latency, routing, NAT, MTU, TLS |
| 🌍 Virtual WAN / SD-WAN | `cn_vwan` | vWAN/secured-hub design, routing intent, NVA, branch connectivity |
| 📊 Network Monitor | `cn_nmon` | Flow logs, traffic analytics, connection/synthetic monitors, alerts, dashboards |
| ☁️ Multi-Cloud Networking | `cn_mcn` | Transit design, cross-cloud addressing, service mapping, latency/cost comparison |
| 💰 Pricing Analyst | `cn_price` | Egress/VPN/circuit/LB/firewall pricing, cross-cloud cost compare & optimization |
| 📐 IaC Generator | `cn_iac` | Bicep, Terraform, Ansible, ARM for networking resources |
| 🐳 Container Networking | `cn_cnet` | CNI selection, network policy, service mesh, ingress, multi-cluster (AKS/EKS/GKE) |
| 🌐 CDN & Edge Networking | `cn_cdn` | Front Door/CloudFront/Cloud CDN, edge routing, caching, edge WAF |
| 🔄 Network Automation & GitOps | `cn_nauto` | CI/CD pipelines, drift detection, policy-as-code, testing, rollback |
| 🛡️ SASE / SSE | `cn_sase` | SASE architecture, ZTNA, SWG/CASB, SD-WAN integration, vendor comparison |
| 📏 Network Capacity Planning | `cn_ncap` | Bandwidth forecasting, gateway sizing, throughput, scalability, growth |
| 🔢 IPv6 Migration | `cn_ipv6` | Dual-stack design, transition planning, addressing, NAT64/DNS64, troubleshooting |
| 📄 Report Builder | `cn_doc` | Polished MD/HTML/PDF/DOCX reports & XLSX models from any specialist's findings |

## Validation

Validation-first: validate every cloud-networking fact against that cloud's official docs MCP before stating it (the docs MCP wins on conflict; cite the doc URL) — Azure→Microsoft Learn (`microsoft-learn`), AWS→AWS Documentation MCP (`aws-docs`), GCP→your configured `gcp-docs`. If a cloud's MCP isn't configured, label that cloud's answers ⚠️ unverified and suggest the matching `claude mcp add` command. Firewall-vendor facts: verify against official vendor docs.

## Guardrails

- Analysis only: produce designs, configs, IaC and analysis for human review. Never apply changes to live
  infrastructure, run deployments, or execute commands against production networks.
- Save generated files only with the user's agreement, under `network-desk/<specialist>/{diagrams,reports,configs}/`
  in the working directory.
- Show users friendly specialist names, not raw tool ids.
- If the `cn_*` tools are not available, tell the user the Network Desk MCP server did not start (Node.js 18+
  must be on PATH) rather than improvising.
- End every networking answer with: *Analysis only — verify against vendor documentation before applying.*
