/**
 * Shared HTTP router for Vercel Serverless (api/index.js) and local Node server (server.js).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CANONICAL_URL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
  STEAMPULSE_GUIDES,
} from "./config.js";
import { buildLlmsTxt, buildOpenApiSpec, buildX402Catalog } from "./discovery.js";
import { MCP_TOOLS, handleMcpRequest } from "./mcp.js";
import { renderBadgeSvg, renderGuidePage, renderHomePage, renderReportPage } from "./pages.js";
import {
  auditSteamApp,
  fetchSteamDeals,
  getSampleAppAudit,
  getSampleDeals,
  getSampleSearch,
  parseBoolFlag,
  searchSteamCatalog,
  validateAppParams,
  validateDealsParams,
  validateSearchParams,
} from "./steamEngine.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  getKitManifest,
  verifyKitToken,
  verifyOnChainStablecoinOrder,
} from "./txVerifier.js";
import {
  buildPaymentRequiredBody,
  encodeBase64Json,
  extractPaymentHeader,
  verifyAndSettleX402,
} from "./x402.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT, Authorization",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    ...extra,
  };
}

function sendRaw(req, res, statusCode, body, headers = {}) {
  res.writeHead(statusCode, corsHeaders(headers));
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}

function sendJson(req, res, statusCode, data, extraHeaders = {}) {
  sendRaw(req, res, statusCode, JSON.stringify(data, null, 2), {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
}

function sendHtml(req, res, statusCode, html) {
  sendRaw(req, res, statusCode, html, {
    "Content-Type": "text/html; charset=utf-8",
  });
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  if (host.includes("steam.psyverse.fun")) return CANONICAL_URL;
  if (!host) return CANONICAL_URL;
  const proto = req.headers["x-forwarded-proto"] || (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function handlePaidX402Route({
  req,
  res,
  baseUrl,
  amountAtomic,
  description,
  bazaarMeta,
  validateInput,
  runner,
}) {
  const resourceUrl = `${baseUrl}${new URL(req.url, baseUrl).pathname}`;
  const paymentPayload = extractPaymentHeader(req.headers);

  if (!paymentPayload) {
    const body = buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta });
    return sendJson(req, res, 402, body, { "PAYMENT-REQUIRED": encodeBase64Json(body) });
  }

  const inputError = validateInput ? validateInput() : null;
  if (inputError) {
    return sendJson(req, res, 400, { error: inputError });
  }

  const settled = await verifyAndSettleX402({
    paymentPayload,
    amountAtomic,
    resourceUrl,
    description,
  });

  if (!settled.ok) {
    const body = {
      ...buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta }),
      verificationFailedReason: settled.reason,
    };
    return sendJson(req, res, 402, body, { "PAYMENT-REQUIRED": encodeBase64Json(body) });
  }

  const result = await runner();
  const receiptHeader = encodeBase64Json({
    success: true,
    payer: settled.payer,
    settlement: settled.settlement,
  });
  return sendJson(
    req,
    res,
    200,
    { ...result, x402_settlement: settled.settlement },
    { "PAYMENT-RESPONSE": receiptHeader, "X-PAYMENT-RESPONSE": receiptHeader }
  );
}

export async function routeRequest(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  const baseUrl = getBaseUrl(req);
  const parsedUrl = new URL(req.url, baseUrl);
  const pathname = parsedUrl.pathname;

  try {
    if (pathname === "/" && (req.method === "GET" || req.method === "HEAD")) {
      return sendHtml(req, res, 200, renderHomePage(baseUrl));
    }

    if (pathname.startsWith("/guides/") && (req.method === "GET" || req.method === "HEAD")) {
      const slug = pathname.replace("/guides/", "").replace(/\/$/, "");
      const guide = STEAMPULSE_GUIDES.find((g) => g.slug === slug);
      if (!guide) return sendJson(req, res, 404, { error: "Guide not found" });
      return sendHtml(req, res, 200, renderGuidePage(guide, baseUrl));
    }

    if (pathname === "/report" && (req.method === "GET" || req.method === "HEAD")) {
      const appid = parsedUrl.searchParams.get("appid");
      const query = parsedUrl.searchParams.get("q") || parsedUrl.searchParams.get("query") || "";
      let audit;
      if (!appid && !query) {
        audit = getSampleAppAudit();
      } else {
        const err = validateAppParams({ appid, query });
        audit = err ? { found: false, error: err } : await auditSteamApp({ appid, query }).catch(() => getSampleAppAudit());
      }
      return sendHtml(req, res, audit?.found ? 200 : 404, renderReportPage(audit, baseUrl));
    }

    if (pathname === "/badge.svg" && (req.method === "GET" || req.method === "HEAD")) {
      const appid = parsedUrl.searchParams.get("appid") || "2379780";
      const audit = await auditSteamApp({ appid, includeRegionalParity: false }).catch(() => getSampleAppAudit());
      const svg = renderBadgeSvg({
        appid: audit?.appid || appid,
        name: audit?.name || `Steam ${appid}`,
        ccu: audit?.metrics?.liveConcurrentPlayers ?? null,
        price: audit?.pricing?.formatted || "Steam",
      });
      return sendRaw(req, res, 200, svg, { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=300" });
    }

    if (pathname === "/icon.svg" && (req.method === "GET" || req.method === "HEAD")) {
      const buf = fs.readFileSync(path.join(PUBLIC_DIR, "icon.svg"));
      return sendRaw(req, res, 200, buf, { "Content-Type": "image/svg+xml; charset=utf-8" });
    }

    if (pathname === "/og.png" && (req.method === "GET" || req.method === "HEAD")) {
      const ogPath = path.join(PUBLIC_DIR, "og.png");
      if (fs.existsSync(ogPath)) {
        const buf = fs.readFileSync(ogPath);
        return sendRaw(req, res, 200, buf, { "Content-Type": "image/png" });
      }
      return sendJson(req, res, 404, { error: "og.png not generated yet" });
    }

    if (pathname === "/robots.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`, {
        "Content-Type": "text/plain; charset=utf-8",
      });
    }

    if (pathname === "/sitemap.xml" && (req.method === "GET" || req.method === "HEAD")) {
      const urls = [
        `${baseUrl}/`,
        `${baseUrl}/report?appid=2379780`,
        ...STEAMPULSE_GUIDES.map((g) => `${baseUrl}/guides/${g.slug}`),
      ];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url><loc>${u}</loc></url>`)
        .join("\n")}\n</urlset>\n`;
      return sendRaw(req, res, 200, xml, { "Content-Type": "application/xml; charset=utf-8" });
    }

    if (pathname === "/llms.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, buildLlmsTxt(baseUrl), { "Content-Type": "text/plain; charset=utf-8" });
    }

    if (pathname === "/openapi.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildOpenApiSpec(baseUrl));
    }

    if (
      (pathname === "/.well-known/x402" || pathname === "/.well-known/x402.json" || pathname === "/api/x402/catalog") &&
      (req.method === "GET" || req.method === "HEAD")
    ) {
      return sendJson(req, res, 200, buildX402Catalog(baseUrl));
    }

    if (pathname === "/.well-known/mcp.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
        name: "io.github.gewenbo01-debug/steampulse-x402",
        title: SERVICE_NAME,
        version: SERVICE_VERSION,
        description: "Zero-key Steam Store catalog search, live CCU, deals & regional pricing oracle.",
        url: baseUrl,
        remotes: [{ type: "streamable-http", url: `${baseUrl}/mcp` }],
      });
    }

    if (pathname === "/api/health" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        status: "ok",
        service: SERVICE_ID,
        version: SERVICE_VERSION,
        payTo: PAY_TO_ADDRESS,
        ens: "gewenbo.eth",
        network: "eip155:8453",
        timestamp: new Date().toISOString(),
      });
    }

    if (pathname === "/api/sample/search" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleSearch());
    }

    if (pathname === "/api/sample/app" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleAppAudit());
    }

    if (pathname === "/api/sample/deals" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleDeals());
    }

    if (pathname === "/api/kit-manifest" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getKitManifest());
    }

    if (pathname === "/api/sample-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const zip = buildSampleZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="steampulse-sample-kit.zip"',
        "Content-Length": String(zip.length),
      });
    }

    if (pathname === "/api/preview" && (req.method === "GET" || req.method === "HEAD")) {
      const q = parsedUrl.searchParams.get("q") || parsedUrl.searchParams.get("query") || "Balatro";
      const genre = parsedUrl.searchParams.get("genre") || "";
      const maxPriceUsd = parsedUrl.searchParams.get("maxPriceUsd") || "";
      const err = validateSearchParams({ query: q, genre, maxPriceUsd });
      if (err) return sendJson(req, res, 400, { error: err });
      if (/^\d+$/.test(q.trim())) {
        const audit = await auditSteamApp({ appid: Number(q.trim()) });
        return sendJson(req, res, audit.found ? 200 : 404, audit);
      }
      const data = await searchSteamCatalog({
        query: q,
        genre,
        maxPriceUsd: maxPriceUsd || null,
        limit: 5,
      });
      return sendJson(req, res, 200, data);
    }

    if (pathname === "/api/verify-tx" && req.method === "POST") {
      const body = await readJsonBody(req);
      const result = await verifyOnChainStablecoinOrder({
        chain: body.chain || "base",
        txHash: body.txHash || "",
      });
      return sendJson(req, res, result.status, result);
    }

    if (pathname === "/api/download-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const token = parsedUrl.searchParams.get("token") || "";
      const check = verifyKitToken(token);
      if (!check.valid) return sendJson(req, res, 401, { error: check.reason });
      const zip = buildZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="steampulse-indie-intel-kit-v1.0.zip"',
        "Content-Length": String(zip.length),
      });
    }

    if (pathname === "/api/steam/search") {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const params = {
        query: parsedUrl.searchParams.get("query") ?? parsedUrl.searchParams.get("q") ?? body.query ?? "",
        genre: parsedUrl.searchParams.get("genre") ?? body.genre ?? "",
        maxPriceUsd: parsedUrl.searchParams.get("maxPriceUsd") ?? body.maxPriceUsd ?? null,
        onSaleOnly: parseBoolFlag(parsedUrl.searchParams.get("onSaleOnly") ?? body.onSaleOnly),
        freeOnly: parseBoolFlag(parsedUrl.searchParams.get("freeOnly") ?? body.freeOnly),
        platform: parsedUrl.searchParams.get("platform") ?? body.platform ?? "",
        minMetascore: parsedUrl.searchParams.get("minMetascore") ?? body.minMetascore ?? null,
        cc: parsedUrl.searchParams.get("cc") ?? body.cc ?? "US",
        limit: parsedUrl.searchParams.get("limit") ?? body.limit ?? 10,
      };
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.searchAtomic,
        description: "Live Steam catalog search with genre, price, discount & CCU filters ($0.004 Base USDC)",
        bazaarMeta: {
          queryParams: { query: "Balatro", genre: "Indie", maxPriceUsd: "20" },
          querySchema: {
            type: "object",
            properties: {
              query: { type: "string", description: "Game title or search keyword" },
              genre: { type: "string", description: "Optional genre filter (e.g. Indie, Action, Strategy)" },
              maxPriceUsd: { type: "string", description: "Optional max USD price" },
              onSaleOnly: { type: "string", description: "true to filter discounted games" },
            },
          },
          outputExample: getSampleSearch(),
        },
        validateInput: () => validateSearchParams(params),
        runner: () => searchSteamCatalog(params),
      });
    }

    if (pathname === "/api/steam/app") {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const params = {
        appid: parsedUrl.searchParams.get("appid") ?? body.appid ?? "",
        query: parsedUrl.searchParams.get("query") ?? parsedUrl.searchParams.get("q") ?? body.query ?? "",
        cc: parsedUrl.searchParams.get("cc") ?? body.cc ?? "US",
      };
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.appAuditAtomic,
        description: "Steam App market audit: live CCU, regional pricing parity & Boxleiter estimate ($0.005 Base USDC)",
        bazaarMeta: {
          queryParams: { appid: "2379780", cc: "US" },
          querySchema: {
            type: "object",
            properties: {
              appid: { type: "string", description: "Numeric Steam AppID (e.g. 2379780)" },
              query: { type: "string", description: "Game title if appid is omitted" },
              cc: { type: "string", description: "Primary 2-letter store region (default US)" },
            },
          },
          outputExample: getSampleAppAudit(),
        },
        validateInput: () => validateAppParams(params),
        runner: () => auditSteamApp(params),
      });
    }

    if (pathname === "/api/steam/deals") {
      const body = req.method === "POST" ? await readJsonBody(req) : {};
      const params = {
        category: parsedUrl.searchParams.get("category") ?? body.category ?? "specials",
        minDiscount: parsedUrl.searchParams.get("minDiscount") ?? body.minDiscount ?? 0,
        maxPriceUsd: parsedUrl.searchParams.get("maxPriceUsd") ?? body.maxPriceUsd ?? null,
        cc: parsedUrl.searchParams.get("cc") ?? body.cc ?? "US",
        limit: parsedUrl.searchParams.get("limit") ?? body.limit ?? 15,
      };
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.dealsAtomic,
        description: "Live Steam specials, top sellers & new releases feed ($0.003 Base USDC)",
        bazaarMeta: {
          queryParams: { category: "specials", minDiscount: "30", maxPriceUsd: "20" },
          querySchema: {
            type: "object",
            properties: {
              category: { type: "string", enum: ["specials", "top_sellers", "new_releases", "coming_soon", "all"] },
              minDiscount: { type: "string", description: "Minimum discount % (e.g. 30)" },
              maxPriceUsd: { type: "string", description: "Max final price in USD" },
            },
          },
          outputExample: getSampleDeals(),
        },
        validateInput: () => validateDealsParams(params),
        runner: () => fetchSteamDeals(params),
      });
    }

    if (pathname === "/mcp") {
      if (req.method === "GET" || req.method === "HEAD") {
        return sendJson(req, res, 200, {
          name: SERVICE_ID,
          transport: "streamable-http",
          protocolVersion: "2024-11-05",
          endpoint: `${baseUrl}/mcp`,
          tools: MCP_TOOLS,
        });
      }
      if (req.method === "POST") {
        const body = await readJsonBody(req);
        const result = await handleMcpRequest({ body, headers: req.headers, baseUrl });
        return sendJson(req, res, result.status, result.body);
      }
    }

    return sendJson(req, res, 404, { error: "Not Found", path: pathname });
  } catch (err) {
    return sendJson(req, res, 400, { error: err.message || "Bad Request" });
  }
}
