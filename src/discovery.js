/**
 * Discovery descriptors for SteamPulse x402: /.well-known/x402.json, /openapi.json, /llms.txt
 */

import {
  BASE_USDC_ADDRESS,
  CANONICAL_URL,
  GITHUB_REPO_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";

function buildAccept(amountAtomic, description, resourceUrl) {
  return [
    {
      scheme: "exact",
      network: "eip155:8453",
      amount: String(amountAtomic),
      asset: BASE_USDC_ADDRESS,
      payTo: PAY_TO_ADDRESS,
      maxTimeoutSeconds: 120,
      extra: {
        name: "USD Coin",
        version: "2",
        resource: resourceUrl,
        description,
      },
    },
  ];
}

export function buildX402Catalog(baseUrl = CANONICAL_URL) {
  return {
    version: "x402/2",
    x402Version: 2,
    service: `${SERVICE_NAME} — Steam Catalog Search, Live CCU & Regional Pricing Oracle`,
    provider: {
      name: SERVICE_NAME,
      description:
        "Zero-API-key Steam Store catalog search (genre, max price, discount, platform), live concurrent players (CCU), Boxleiter revenue estimate, US/CN/JP/DE regional pricing parity & deals feed via Base USDC (x402) or MCP.",
      ens: "gewenbo.eth",
      wallet: PAY_TO_ADDRESS,
      url: baseUrl,
      github: GITHUB_REPO_URL,
      paymentPortal: PAYMENT_PORTAL,
      bundleHub: HUB_URL,
    },
    mcp: {
      transport: "streamable-http",
      url: `${baseUrl}/mcp`,
      tools: [
        "search_steam_catalog",
        "audit_steam_app_market",
        "get_steam_deals_feed",
        "search_steam_catalog_paid",
        "audit_steam_app_paid",
        "get_steam_deals_paid",
      ],
    },
    resources: [
      {
        method: "GET",
        url: `${baseUrl}/api/sample/search`,
        pricing: "FREE",
        description: "Deterministic Steam catalog search sample output",
      },
      {
        method: "GET",
        url: `${baseUrl}/api/sample/app`,
        pricing: "FREE",
        description: "Deterministic Steam app market, CCU & regional pricing sample",
      },
      {
        method: "GET",
        url: `${baseUrl}/api/sample/deals`,
        pricing: "FREE",
        description: "Deterministic Steam specials & discounts sample",
      },
      {
        method: "GET",
        url: `${baseUrl}/api/steam/search`,
        pricing: "$0.004 USDC (Base)",
        description: "Live Steam catalog search with name, genre, maxPriceUsd, onSaleOnly & CCU enrichment",
        accepts: buildAccept(
          PRICING.searchAtomic,
          "Live Steam catalog search with genre, price, discount & CCU filters ($0.004 Base USDC)",
          `${baseUrl}/api/steam/search`
        ),
      },
      {
        method: "GET",
        url: `${baseUrl}/api/steam/app`,
        pricing: "$0.005 USDC (Base)",
        description: "Steam App market audit: live CCU, reviews, Boxleiter estimate & US/CN/JP/DE regional pricing",
        accepts: buildAccept(
          PRICING.appAuditAtomic,
          "Steam App market audit: live CCU, regional pricing parity & Boxleiter estimate ($0.005 Base USDC)",
          `${baseUrl}/api/steam/app`
        ),
      },
      {
        method: "GET",
        url: `${baseUrl}/api/steam/deals`,
        pricing: "$0.003 USDC (Base)",
        description: "Live Steam specials, top sellers & new releases feed with discount & price filters",
        accepts: buildAccept(
          PRICING.dealsAtomic,
          "Live Steam specials, top sellers & new releases feed ($0.003 Base USDC)",
          `${baseUrl}/api/steam/deals`
        ),
      },
    ],
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  return {
    openapi: "3.1.0",
    info: {
      title: `${SERVICE_NAME} API`,
      version: SERVICE_VERSION,
      description:
        "Zero-API-key Steam Store catalog search, live concurrent players (CCU), specials feed & regional pricing parity oracle with x402 Base USDC micropayments.",
      "x-guidance":
        "Use FREE /api/sample/search, /api/sample/app, /api/sample/deals for previews. Use PAID /api/steam/search ($0.004), /api/steam/app ($0.005), or /api/steam/deals ($0.003) via Base USDC x402.",
      contact: { name: "Gewenbo", url: PAYMENT_PORTAL },
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          operationId: "healthCheck",
          summary: "Service health & payment configuration",
          security: [],
          responses: { "200": { description: "Healthy service status" } },
        },
      },
      "/api/sample/search": {
        get: {
          operationId: "sampleSteamSearch",
          summary: "Free deterministic Steam catalog search sample",
          security: [],
          responses: { "200": { description: "Sample Steam search JSON" } },
        },
      },
      "/api/sample/app": {
        get: {
          operationId: "sampleSteamApp",
          summary: "Free deterministic Steam app audit sample",
          security: [],
          responses: { "200": { description: "Sample Steam app audit JSON" } },
        },
      },
      "/api/sample/deals": {
        get: {
          operationId: "sampleSteamDeals",
          summary: "Free deterministic Steam deals feed sample",
          security: [],
          responses: { "200": { description: "Sample Steam deals JSON" } },
        },
      },
      "/api/steam/search": {
        get: {
          operationId: "searchSteamCatalogX402",
          summary: "Search Steam catalog by title, genre, max price, discount, platform & live CCU ($0.004 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.004", currency: "USD" },
          },
          parameters: [
            { name: "query", in: "query", schema: { type: "string" } },
            { name: "genre", in: "query", schema: { type: "string" } },
            { name: "maxPriceUsd", in: "query", schema: { type: "number" } },
            { name: "onSaleOnly", in: "query", schema: { type: "boolean" } },
            { name: "freeOnly", in: "query", schema: { type: "boolean" } },
            { name: "platform", in: "query", schema: { type: "string", enum: ["windows", "mac", "linux"] } },
            { name: "cc", in: "query", schema: { type: "string", default: "US" } },
            { name: "limit", in: "query", schema: { type: "integer", default: 10 } },
          ],
          responses: {
            "200": { description: "Normalized Steam search results with SHA-256 auditReceipt" },
            "402": { description: "x402 Payment Required ($0.004 Base USDC)" },
          },
        },
      },
      "/api/steam/app": {
        get: {
          operationId: "auditSteamAppX402",
          summary: "Audit a Steam AppID or title for live CCU, reviews & regional pricing ($0.005 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.005", currency: "USD" },
          },
          parameters: [
            { name: "appid", in: "query", schema: { type: "integer" } },
            { name: "query", in: "query", schema: { type: "string" } },
            { name: "cc", in: "query", schema: { type: "string", default: "US" } },
          ],
          responses: {
            "200": { description: "Detailed Steam app market audit with SHA-256 auditReceipt" },
            "402": { description: "x402 Payment Required ($0.005 Base USDC)" },
          },
        },
      },
      "/api/steam/deals": {
        get: {
          operationId: "getSteamDealsX402",
          summary: "Fetch Steam specials, top sellers & new releases filtered by discount/price ($0.003 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.003", currency: "USD" },
          },
          parameters: [
            { name: "category", in: "query", schema: { type: "string", enum: ["specials", "top_sellers", "new_releases", "coming_soon", "all"] } },
            { name: "minDiscount", in: "query", schema: { type: "number" } },
            { name: "maxPriceUsd", in: "query", schema: { type: "number" } },
            { name: "cc", in: "query", schema: { type: "string", default: "US" } },
            { name: "limit", in: "query", schema: { type: "integer", default: 15 } },
          ],
          responses: {
            "200": { description: "Filtered Steam deals feed" },
            "402": { description: "x402 Payment Required ($0.003 Base USDC)" },
          },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  return `# ${SERVICE_NAME}
> Zero-API-key Steam Store catalog search, live concurrent players (CCU), regional pricing parity & deals oracle for AI agents and indie game studios.

## Endpoints
- Health: ${baseUrl}/api/health
- Free Samples: ${baseUrl}/api/sample/search | ${baseUrl}/api/sample/app | ${baseUrl}/api/sample/deals
- Paid x402 Search ($0.004 Base USDC): ${baseUrl}/api/steam/search?query=Balatro&genre=Indie&maxPriceUsd=20
- Paid x402 App Audit ($0.005 Base USDC): ${baseUrl}/api/steam/app?appid=2379780
- Paid x402 Deals Feed ($0.003 Base USDC): ${baseUrl}/api/steam/deals?category=specials&minDiscount=40
- Remote MCP (Streamable HTTP): ${baseUrl}/mcp
- Local stdio CLI: npx -y github:gewenbo01-debug/steampulse-x402 --stdio
- $19 Indie Intel Kit ZIP (5 chains + PayPal): ${baseUrl}/#checkout
- All-36-Kit Sovereign AI Bundle ($59): ${HUB_URL}
`;
}
