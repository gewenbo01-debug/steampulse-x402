# SteamPulse x402
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-steampulse-x402-8281c516/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-steampulse-x402-8281c516)


Zero-API-key Steam Store catalog search (genre, max price, discount, platform), live concurrent players (CCU), US/CN/JP/DE regional pricing parity & specials feed for AI agents and indie game studios.

## Links

- **Live:** [steam.psyverse.fun](https://steam.psyverse.fun)
- **GitHub:** [github.com/gewenbo01-debug/steampulse-x402](https://github.com/gewenbo01-debug/steampulse-x402)
- **Glama MCP Connector:** [glama.ai/mcp/connectors/io.github.gewenbo01-debug/steampulse-x402](https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/steampulse-x402)
- **All-36-Kit Bundle ($59):** [sovereign-ai.psyverse.fun](https://sovereign-ai.psyverse.fun)
- **Payment Portal:** [psyverse.fun/payment](https://psyverse.fun/payment)

## Quick Start (Zero-Cost Local MCP / CLI)

```bash
npx -y github:gewenbo01-debug/steampulse-x402 --search "Balatro" --genre Indie --max-price 20
npx -y github:gewenbo01-debug/steampulse-x402 --app 2379780
npx -y github:gewenbo01-debug/steampulse-x402 --deals specials --min-discount 40
npx -y github:gewenbo01-debug/steampulse-x402 --stdio
```

## Paid x402 Base USDC Endpoints

- `GET /api/steam/search` — `$0.004` Base USDC (name, genre, maxPriceUsd, onSaleOnly, freeOnly, platform + live CCU)
- `GET /api/steam/app` — `$0.005` Base USDC (live CCU, reviews, Boxleiter revenue estimate & US/CN/JP/DE pricing parity)
- `GET /api/steam/deals` — `$0.003` Base USDC (specials, top sellers & new releases feed)
- `POST /mcp` — Streamable HTTP MCP server (`6` read-only annotated tools)

## Self-Hosted Indie Intel Kit ($19)

Unlock the 8-file production ZIP via 5-chain USDC/USDT (`/api/verify-tx`) or PayPal: [steam.psyverse.fun/#checkout](https://steam.psyverse.fun/#checkout).

## About

Part of the [Psyverse](https://psyverse.fun) portfolio by [Gewenbo](https://psyverse.fun) (`gewenbo.eth`).
