/**
 * Streamable HTTP & stdio MCP Server for SteamPulse x402.
 */

import { PRICING, SERVICE_ID, SERVICE_NAME, SERVICE_VERSION } from "./config.js";
import {
  auditSteamApp,
  fetchSteamDeals,
  parseBoolFlag,
  searchSteamCatalog,
  validateAppParams,
  validateDealsParams,
  validateSearchParams,
} from "./steamEngine.js";
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const TOOL_LIST = [
  {
    name: "search_steam_catalog",
    description:
      "Search the live Steam Store catalog by game title, genre, max USD price, sale status, platform, and minimum Metacritic score without API keys.",
    annotations: {
      title: "Steam Catalog Search (Genre & Price Filters)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", maxLength: 120, description: "Search term or game title (e.g. Balatro, roguelike)" },
        genre: { type: "string", maxLength: 60, description: "Optional genre filter (e.g. Indie, Action, Strategy, RPG)" },
        maxPriceUsd: { type: "number", minimum: 0, maximum: 1000, description: "Optional maximum final price in USD" },
        onSaleOnly: { type: "boolean", description: "Only return discounted titles" },
        freeOnly: { type: "boolean", description: "Only return free-to-play titles" },
        platform: { type: "string", enum: ["windows", "mac", "linux"], description: "Optional OS platform filter" },
        cc: { type: "string", maxLength: 2, description: "2-letter store country code (default US)" },
        limit: { type: "integer", minimum: 1, maximum: 25, description: "Max results (default 10)" },
      },
    },
  },
  {
    name: "audit_steam_app_market",
    description:
      "Inspect a Steam AppID or game title for live concurrent players (CCU), recommendation count, Boxleiter revenue estimate, and US/CN/JP/DE regional pricing parity.",
    annotations: {
      title: "Steam App Market, CCU & Regional Pricing Audit",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        appid: { type: "integer", minimum: 1, description: "Numeric Steam AppID (e.g. 2379780 or 367520)" },
        query: { type: "string", maxLength: 120, description: "Game title if appid is omitted" },
        cc: { type: "string", maxLength: 2, description: "Primary 2-letter store country code (default US)" },
        includeRegionalParity: { type: "boolean", description: "Compare US/CN/JP/DE regional prices (default true)" },
      },
    },
  },
  {
    name: "get_steam_deals_feed",
    description:
      "Fetch live Steam Specials, Top Sellers, or New Releases filtered by minimum discount percentage and maximum price.",
    annotations: {
      title: "Live Steam Deals & Top Sellers Feed",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        category: {
          type: "string",
          enum: ["specials", "top_sellers", "new_releases", "coming_soon", "all"],
          description: "Featured category (default specials)",
        },
        minDiscount: { type: "number", minimum: 0, maximum: 99, description: "Minimum discount percentage (default 0)" },
        maxPriceUsd: { type: "number", minimum: 0, maximum: 1000, description: "Optional max final price" },
        cc: { type: "string", maxLength: 2, description: "Store country code (default US)" },
        limit: { type: "integer", minimum: 1, maximum: 30, description: "Max items (default 15)" },
      },
    },
  },
  {
    name: "search_steam_catalog_paid",
    description:
      "Paid x402 endpoint ($0.004 Base USDC): search Steam Store catalog with genre/price/discount filters and live CCU enrichment.",
    annotations: {
      title: "Paid Steam Catalog Search (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        query: { type: "string", maxLength: 120 },
        genre: { type: "string", maxLength: 60 },
        maxPriceUsd: { type: "number", minimum: 0, maximum: 1000 },
        onSaleOnly: { type: "boolean" },
        limit: { type: "integer", minimum: 1, maximum: 25 },
      },
    },
  },
  {
    name: "audit_steam_app_paid",
    description:
      "Paid x402 endpoint ($0.005 Base USDC): full Steam AppID live CCU, regional pricing parity & Boxleiter estimate with SHA-256 auditReceipt.",
    annotations: {
      title: "Paid Steam App Market Audit (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        appid: { type: "integer", minimum: 1 },
        query: { type: "string", maxLength: 120 },
        cc: { type: "string", maxLength: 2 },
      },
    },
  },
  {
    name: "get_steam_deals_paid",
    description:
      "Paid x402 endpoint ($0.003 Base USDC): filtered live Steam specials, top sellers & new releases feed.",
    annotations: {
      title: "Paid Steam Deals Feed (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        category: { type: "string", enum: ["specials", "top_sellers", "new_releases", "coming_soon", "all"] },
        minDiscount: { type: "number", minimum: 0, maximum: 99 },
        maxPriceUsd: { type: "number", minimum: 0, maximum: 1000 },
        limit: { type: "integer", minimum: 1, maximum: 30 },
      },
    },
  },
];

export const MCP_TOOLS = TOOL_LIST;

function jsonRpcOk(id, result) {
  return { status: 200, body: { jsonrpc: "2.0", id: id ?? null, result } };
}

function jsonRpcErr(id, code, message, data = undefined) {
  return { status: 200, body: { jsonrpc: "2.0", id: id ?? null, error: { code, message, data } } };
}

function toolTextResult(data, isError = false) {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
    structuredContent: data,
    isError,
  };
}

async function handlePaidMcpCall({ id, args, headers, meta, resourceUrl, amountAtomic, description, validator, runner }) {
  const errMsg = validator ? validator(args) : null;
  if (errMsg) return jsonRpcOk(id, toolTextResult({ error: errMsg }, true));

  const paymentPayload = extractPaymentHeader(headers || {}, meta);
  if (!paymentPayload) {
    const reqBody = buildPaymentRequiredBody({ amountAtomic, resourceUrl, description });
    return jsonRpcErr(id, 402, "Payment Required (Base USDC via x402)", reqBody);
  }

  const settled = await verifyAndSettleX402({
    paymentPayload,
    amountAtomic,
    resourceUrl,
    description,
  });
  if (!settled.ok) {
    const reqBody = {
      ...buildPaymentRequiredBody({ amountAtomic, resourceUrl, description }),
      verificationFailedReason: settled.reason,
    };
    return jsonRpcErr(id, 402, settled.reason, reqBody);
  }

  const result = await runner();
  return jsonRpcOk(id, toolTextResult({ ...result, x402_settlement: settled.settlement }));
}

export async function handleMcpRequest({ body, headers = {}, baseUrl = "https://steam.psyverse.fun" }) {
  if (!body || typeof body !== "object") {
    return jsonRpcErr(null, -32600, "Invalid JSON-RPC request body");
  }

  const { id, method, params } = body;

  if (method === "initialize") {
    return jsonRpcOk(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: { listChanged: false } },
      serverInfo: {
        name: SERVICE_ID,
        title: SERVICE_NAME,
        version: SERVICE_VERSION,
      },
    });
  }

  if (method === "notifications/initialized" || method === "ping") {
    return jsonRpcOk(id, {});
  }

  if (method === "tools/list") {
    return jsonRpcOk(id, { tools: TOOL_LIST });
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const args = params?.arguments || {};
    const meta = params?._meta || null;

    if (toolName === "search_steam_catalog") {
      const errMsg = validateSearchParams(args);
      if (errMsg) return jsonRpcOk(id, toolTextResult({ error: errMsg }, true));
      const data = await searchSteamCatalog({
        query: args.query,
        genre: args.genre,
        maxPriceUsd: args.maxPriceUsd,
        onSaleOnly: parseBoolFlag(args.onSaleOnly),
        freeOnly: parseBoolFlag(args.freeOnly),
        platform: args.platform,
        cc: args.cc || "US",
        limit: args.limit || 10,
      });
      return jsonRpcOk(id, toolTextResult(data));
    }

    if (toolName === "audit_steam_app_market") {
      const errMsg = validateAppParams(args);
      if (errMsg) return jsonRpcOk(id, toolTextResult({ error: errMsg }, true));
      const data = await auditSteamApp({
        appid: args.appid,
        query: args.query,
        cc: args.cc || "US",
        includeRegionalParity: args.includeRegionalParity !== false,
      });
      return jsonRpcOk(id, toolTextResult(data, !data.found));
    }

    if (toolName === "get_steam_deals_feed") {
      const errMsg = validateDealsParams(args);
      if (errMsg) return jsonRpcOk(id, toolTextResult({ error: errMsg }, true));
      const data = await fetchSteamDeals({
        category: args.category || "specials",
        minDiscount: args.minDiscount || 0,
        maxPriceUsd: args.maxPriceUsd,
        cc: args.cc || "US",
        limit: args.limit || 15,
      });
      return jsonRpcOk(id, toolTextResult(data));
    }

    if (toolName === "search_steam_catalog_paid") {
      return handlePaidMcpCall({
        id,
        args,
        headers,
        meta,
        resourceUrl: `${baseUrl}/api/steam/search`,
        amountAtomic: PRICING.searchAtomic,
        description: "Live Steam catalog search with genre, price, discount & CCU filters ($0.004 Base USDC)",
        validator: validateSearchParams,
        runner: () =>
          searchSteamCatalog({
            query: args.query,
            genre: args.genre,
            maxPriceUsd: args.maxPriceUsd,
            onSaleOnly: parseBoolFlag(args.onSaleOnly),
            limit: args.limit || 10,
          }),
      });
    }

    if (toolName === "audit_steam_app_paid") {
      return handlePaidMcpCall({
        id,
        args,
        headers,
        meta,
        resourceUrl: `${baseUrl}/api/steam/app`,
        amountAtomic: PRICING.appAuditAtomic,
        description: "Steam App market audit: live CCU, regional pricing parity & Boxleiter estimate ($0.005 Base USDC)",
        validator: validateAppParams,
        runner: () =>
          auditSteamApp({
            appid: args.appid,
            query: args.query,
            cc: args.cc || "US",
          }),
      });
    }

    if (toolName === "get_steam_deals_paid") {
      return handlePaidMcpCall({
        id,
        args,
        headers,
        meta,
        resourceUrl: `${baseUrl}/api/steam/deals`,
        amountAtomic: PRICING.dealsAtomic,
        description: "Live Steam specials, top sellers & new releases feed ($0.003 Base USDC)",
        validator: validateDealsParams,
        runner: () =>
          fetchSteamDeals({
            category: args.category || "specials",
            minDiscount: args.minDiscount || 0,
            maxPriceUsd: args.maxPriceUsd,
            limit: args.limit || 15,
          }),
      });
    }

    return jsonRpcErr(id, -32601, `Unknown tool: ${toolName}`);
  }

  return jsonRpcErr(id, -32601, `Unsupported MCP method: ${method}`);
}
