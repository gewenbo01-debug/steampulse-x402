import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EVM_PAYMENT_CHAINS, PAY_TO_ADDRESS } from "../src/config.js";
import { handleMcpRequest } from "../src/mcp.js";
import { routeRequest } from "../src/router.js";
import {
  auditSteamApp,
  clearSteamCache,
  estimateBoxleiterRevenue,
  fetchSteamDeals,
  searchSteamCatalog,
  validateAppParams,
  validateDealsParams,
  validateSearchParams,
} from "../src/steamEngine.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  getKitManifest,
  issueKitToken,
  matchStablecoinTransferFromReceipt,
  verifyKitToken,
} from "../src/txVerifier.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

function mockSteamFetcher(url) {
  const mkRes = (data) =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: async () => data,
    });

  if (url.includes("/api/storesearch/")) {
    return mkRes({
      total: 2,
      items: [
        {
          id: 2379780,
          name: "Balatro",
          price: { currency: "USD", initial: 1499, final: 1499 },
          metascore: "90",
          platforms: { windows: true, mac: true, linux: false },
        },
        {
          id: 367520,
          name: "Hollow Knight",
          price: { currency: "USD", initial: 1499, final: 749 },
          discount_percent: 50,
          metascore: "87",
          platforms: { windows: true, mac: true, linux: true },
        },
      ],
    });
  }
  if (url.includes("/api/appdetails?appids=2379780")) {
    const ccMatch = url.match(/cc=([A-Z]{2})/);
    const cc = ccMatch ? ccMatch[1] : "US";
    const priceMap = {
      US: { currency: "USD", initial: 1499, final: 1499, discount_percent: 0, final_formatted: "$14.99" },
      CN: { currency: "CNY", initial: 5400, final: 5400, discount_percent: 0, final_formatted: "¥ 54.00" },
      JP: { currency: "JPY", initial: 170000, final: 170000, discount_percent: 0, final_formatted: "¥ 1,700" },
      DE: { currency: "EUR", initial: 1399, final: 1399, discount_percent: 0, final_formatted: "13,99€" },
    };
    return mkRes({
      2379780: {
        success: true,
        data: {
          type: "game",
          name: "Balatro",
          steam_appid: 2379780,
          is_free: false,
          developers: ["LocalThunk"],
          publishers: ["Playstack"],
          genres: [{ description: "Casual" }, { description: "Indie" }, { description: "Strategy" }],
          categories: [{ description: "Single-player" }],
          recommendations: { total: 150000 },
          metacritic: { score: 90 },
          price_overview: priceMap[cc] || priceMap.US,
          release_date: { coming_soon: false, date: "Feb 20, 2024" },
          platforms: { windows: true, mac: true, linux: false },
          dlc: [],
        },
      },
    });
  }
  if (url.includes("/api/appdetails?appids=367520")) {
    return mkRes({
      367520: {
        success: true,
        data: {
          type: "game",
          name: "Hollow Knight",
          steam_appid: 367520,
          is_free: false,
          developers: ["Team Cherry"],
          publishers: ["Team Cherry"],
          genres: [{ description: "Action" }, { description: "Indie" }],
          recommendations: { total: 500000 },
          metacritic: { score: 87 },
          price_overview: { currency: "USD", initial: 1499, final: 749, discount_percent: 50, final_formatted: "$7.49" },
          release_date: { coming_soon: false, date: "Feb 24, 2017" },
          platforms: { windows: true, mac: true, linux: true },
          dlc: [1, 2],
        },
      },
    });
  }
  if (url.includes("GetNumberOfCurrentPlayers")) {
    return mkRes({ response: { player_count: 5690, result: 1 } });
  }
  if (url.includes("/api/featuredcategories/")) {
    return mkRes({
      specials: {
        items: [
          { id: 367520, name: "Hollow Knight", original_price: 1499, final_price: 749, discount_percent: 50, currency: "USD", windows_available: true },
          { id: 1145360, name: "Hades", original_price: 2499, final_price: 999, discount_percent: 60, currency: "USD", windows_available: true },
        ],
      },
      top_sellers: { items: [] },
      new_releases: { items: [] },
    });
  }
  throw new Error(`Unexpected mock URL: ${url}`);
}

async function runTests() {
  // 1. Validation & engine unit tests
  assert.equal(validateSearchParams({ query: "Balatro", maxPriceUsd: 20, platform: "windows" }), null);
  assert.ok(validateSearchParams({ platform: "ps5" }));
  assert.ok(validateAppParams({}));
  assert.equal(validateAppParams({ appid: 2379780 }), null);
  assert.ok(validateDealsParams({ category: "invalid" }));

  clearSteamCache();
  const searchRes = await searchSteamCatalog({
    query: "Balatro",
    genre: "Indie",
    onSaleOnly: true,
    maxPriceUsd: 10,
    fetcher: mockSteamFetcher,
  });
  assert.equal(searchRes.returned, 1);
  assert.equal(searchRes.results[0].appid, 367520);
  assert.equal(searchRes.results[0].liveCcu, 5690);
  assert.ok(searchRes.auditReceipt.factsHash.startsWith("sha256:"));

  const auditRes = await auditSteamApp({ appid: 2379780, fetcher: mockSteamFetcher });
  assert.equal(auditRes.found, true);
  assert.equal(auditRes.metrics.liveConcurrentPlayers, 5690);
  assert.equal(auditRes.regionalPricing.CN.currency, "CNY");
  assert.equal(auditRes.regionalPricing.DE.currency, "EUR");
  assert.equal(auditRes.indieRevenueEstimate.isEstimate, true);

  const box = estimateBoxleiterRevenue({ recommendationsTotal: 1000, unitPriceUsd: 15 });
  assert.equal(box.applicable, true);
  assert.ok(box.estimatedNetUsdRange.mid > 100000);

  const dealsRes = await fetchSteamDeals({ category: "specials", minDiscount: 55, fetcher: mockSteamFetcher });
  assert.equal(dealsRes.returned, 1);
  assert.equal(dealsRes.deals[0].appid, 1145360);

  // 2. ZIP, HMAC & 5-chain USDC/USDT verification
  const manifest = getKitManifest();
  assert.equal(manifest.totalFiles, 8);
  const proZip = buildZipBuffer();
  const sampleZip = buildSampleZipBuffer();
  assert.equal(proZip.readUInt32LE(0), 0x04034b50);
  assert.equal(sampleZip.readUInt32LE(0), 0x04034b50);

  const token = issueKitToken({ payer: "0xabc", chain: "arbitrum", tokenSymbol: "USDT", txHash: "0x" + "1".repeat(64), amountUsd: 19 });
  assert.equal(verifyKitToken(token).valid, true);
  assert.equal(verifyKitToken(`${token}tamper`).valid, false);

  const paddedTo = `0x000000000000000000000000${PAY_TO_ADDRESS.slice(2).toLowerCase()}`;
  const paddedFrom = "0x0000000000000000000000001111111111111111111111111111111111111111";
  const arbUsdt = EVM_PAYMENT_CHAINS.arbitrum.tokens.USDT.address;
  const mockReceipt = {
    status: "0x1",
    logs: [
      {
        address: arbUsdt,
        topics: ["0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", paddedFrom, paddedTo],
        data: "0x" + (19_000_000n).toString(16),
      },
    ],
  };
  const matched = matchStablecoinTransferFromReceipt(mockReceipt, EVM_PAYMENT_CHAINS.arbitrum, 19);
  assert.equal(matched?.tokenSymbol, "USDT");
  assert.equal(matched?.amountUsd, 19);

  // 3. MCP annotations & tools/list
  const mcpList = await handleMcpRequest({ body: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
  assert.equal(mcpList.body.result.tools.length, 6);
  for (const t of mcpList.body.result.tools) {
    assert.equal(t.annotations?.readOnlyHint, true);
    assert.equal(t.inputSchema?.additionalProperties, false);
  }

  // 4. Live HTTP server routes & 402-first checks
  const server = http.createServer((req, res) => routeRequest(req, res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    for (const p of [
      "/",
      "/api/health",
      "/api/sample/search",
      "/api/sample/app",
      "/api/sample/deals",
      "/api/sample-kit",
      "/api/kit-manifest",
      "/report",
      "/badge.svg?appid=2379780",
      "/guides/steam-catalog-search-api-without-key",
      "/openapi.json",
      "/.well-known/x402.json",
      "/.well-known/mcp.json",
      "/llms.txt",
      "/sitemap.xml",
      "/robots.txt",
      "/icon.svg",
    ]) {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, 200, `GET ${p} failed with ${r.status}`);
      const h = await fetch(`${base}${p}`, { method: "HEAD" });
      assert.equal(h.status, 200, `HEAD ${p} failed with ${h.status}`);
    }

    for (const paidPath of ["/api/steam/search", "/api/steam/app", "/api/steam/deals"]) {
      const r = await fetch(`${base}${paidPath}`);
      assert.equal(r.status, 402, `Expected 402 for ${paidPath}`);
      assert.ok(r.headers.get("payment-required"), `Missing PAYMENT-REQUIRED header on ${paidPath}`);
    }
  } finally {
    server.close();
  }

  // 5. CLI --stdio MCP roundtrip
  const stdioProc = spawnSync("node", [path.join(PROJECT_ROOT, "bin/cli.mjs"), "--stdio"], {
    input: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }) + "\n",
    encoding: "utf8",
  });
  assert.equal(stdioProc.status, 0);
  const parsedOut = JSON.parse(stdioProc.stdout.trim());
  assert.equal(parsedOut.result.tools.length, 6);

  console.log("PASS: All SteamPulse x402 unit, ZIP, 5-chain, HTTP, 402, and stdio MCP checks passed.");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
