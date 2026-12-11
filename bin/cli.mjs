#!/usr/bin/env node
/**
 * SteamPulse x402 CLI & local stdio MCP Server.
 * Usage:
 *   npx -y github:gewenbo01-debug/steampulse-x402 --search "roguelike" --genre Indie --max-price 20
 *   npx -y github:gewenbo01-debug/steampulse-x402 --app 2379780
 *   npx -y github:gewenbo01-debug/steampulse-x402 --deals specials --min-discount 40
 *   npx -y github:gewenbo01-debug/steampulse-x402 --stdio
 */

import readline from "node:readline";
import { handleMcpRequest } from "../src/mcp.js";
import { auditSteamApp, fetchSteamDeals, searchSteamCatalog } from "../src/steamEngine.js";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--stdio") out.stdio = true;
    else if (a === "--on-sale") out.onSaleOnly = true;
    else if (a === "--free") out.freeOnly = true;
    else if (a === "--search" && argv[i + 1]) out.search = argv[++i];
    else if (a === "--genre" && argv[i + 1]) out.genre = argv[++i];
    else if (a === "--max-price" && argv[i + 1]) out.maxPriceUsd = Number(argv[++i]);
    else if (a === "--app" && argv[i + 1]) out.app = argv[++i];
    else if (a === "--deals") out.deals = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "specials";
    else if (a === "--min-discount" && argv[i + 1]) out.minDiscount = Number(argv[++i]);
    else if (a === "--cc" && argv[i + 1]) out.cc = argv[++i];
    else if (a === "--limit" && argv[i + 1]) out.limit = Number(argv[++i]);
    else if (a === "--help" || a === "-h") out.help = true;
  }
  return out;
}

async function runStdio() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const req = JSON.parse(trimmed);
      const isNotification = req.id === undefined || req.id === null;
      const res = await handleMcpRequest({ body: req });
      if (!isNotification) {
        process.stdout.write(`${JSON.stringify(res.body)}\n`);
      }
    } catch (err) {
      process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } })}\n`);
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.stdio) {
    await runStdio();
    return;
  }
  if (args.help) {
    console.log("SteamPulse x402 CLI — --search <q>, --genre <g>, --max-price <n>, --app <id>, --deals [specials], --stdio");
    return;
  }
  if (args.app) {
    const isNum = /^\d+$/.test(String(args.app).trim());
    const res = await auditSteamApp({
      appid: isNum ? Number(args.app) : null,
      query: isNum ? "" : String(args.app),
      cc: args.cc || "US",
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  if (args.deals) {
    const res = await fetchSteamDeals({
      category: args.deals,
      minDiscount: args.minDiscount || 0,
      maxPriceUsd: args.maxPriceUsd ?? null,
      cc: args.cc || "US",
      limit: args.limit || 10,
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }
  const res = await searchSteamCatalog({
    query: args.search || "Balatro",
    genre: args.genre || "",
    maxPriceUsd: args.maxPriceUsd ?? null,
    onSaleOnly: Boolean(args.onSaleOnly),
    freeOnly: Boolean(args.freeOnly),
    cc: args.cc || "US",
    limit: args.limit || 8,
  });
  console.log(JSON.stringify(res, null, 2));
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.message }));
  process.exit(1);
});
