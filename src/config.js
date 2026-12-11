/**
 * Core configuration for SteamPulse x402.
 */

export const SERVICE_ID = "steampulse-x402";
export const SERVICE_NAME = "SteamPulse x402";
export const SERVICE_VERSION = "1.0.0";
export const CANONICAL_URL = "https://steam.psyverse.fun";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/steampulse-x402";
export const GLAMA_CONNECTOR_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/steampulse-x402";
export const GLAMA_BADGE_URL = "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/steampulse-x402/badges/score.svg";
export const HUB_URL = "https://sovereign-ai.psyverse.fun";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payai.network";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_URL = "https://paypal.me/gewenbo888/19";

export const LICENSE_SIGNING_SECRET =
  process.env.STEAMPULSE_LICENSE_SECRET || "steampulse-x402-indie-intel-secret-2026";

export const PRICING = {
  searchAtomic: "4000", // $0.004 USDC on Base
  appAuditAtomic: "5000", // $0.005 USDC on Base
  dealsAtomic: "3000", // $0.003 USDC on Base
  kitUsd: 19,
  kitAtomic: 19_000_000,
};

export const EVM_PAYMENT_CHAINS = {
  base: {
    name: "Base Mainnet",
    chainId: 8453,
    rpcUrl: "https://mainnet.base.org",
    tokens: {
      USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
    },
    explorer: "https://basescan.org/tx/",
  },
  arbitrum: {
    name: "Arbitrum One",
    chainId: 42161,
    rpcUrl: "https://arb1.arbitrum.io/rpc",
    tokens: {
      USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      USDT: { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
    },
    explorer: "https://arbiscan.io/tx/",
  },
  polygon: {
    name: "Polygon PoS",
    chainId: 137,
    rpcUrl: "https://polygon-bor-rpc.publicnode.com",
    tokens: {
      USDC: { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
      USDT: { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
    },
    explorer: "https://polygonscan.com/tx/",
  },
  ethereum: {
    name: "Ethereum Mainnet",
    chainId: 1,
    rpcUrl: "https://ethereum-rpc.publicnode.com",
    tokens: {
      USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
      USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
    },
    explorer: "https://etherscan.io/tx/",
  },
  optimism: {
    name: "Optimism",
    chainId: 10,
    rpcUrl: "https://mainnet.optimism.io",
    tokens: {
      USDC: { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      USDT: { address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
    },
    explorer: "https://optimistic.etherscan.io/tx/",
  },
};

export const STEAMPULSE_GUIDES = [
  {
    slug: "steam-catalog-search-api-without-key",
    title: "Steam Catalog Search API with Genre & Price Filters (No API Key)",
    description:
      "Query Steam games by name, genre, max USD price, discount status, platform, and live concurrent player counts via x402 Base USDC or Streamable HTTP MCP.",
    keyword: "steam catalog search api no key",
    faqQ: "How can AI agents search the Steam store catalog with genre and price filters without an API key?",
    faqA: "Call GET /api/steam/search ($0.004 Base USDC) or MCP tool search_steam_catalog with query, genre, maxPriceUsd, onSaleOnly, and platform parameters to get normalized prices, genres, Metacritic scores, and live CCU.",
    bodyParagraphs: [
      "Most Steam wrapper APIs gate basic catalog lookups behind monthly SaaS tiers or brittle HTML scraping that breaks whenever store layouts rotate.",
      "SteamPulse x402 normalizes public Steam Store search, appdetails, and SteamStats CCU endpoints behind a single deterministic JSON schema with SHA-256 audit receipts.",
    ],
  },
  {
    slug: "steam-live-concurrent-players-ccu-api",
    title: "Live Steam Concurrent Players (CCU) & Review Velocity API for Agents",
    description:
      "Pull real-time player counts, review totals, and Boxleiter indie revenue estimates for any Steam AppID over x402 or MCP.",
    keyword: "steam concurrent players api",
    faqQ: "How do I fetch live Steam concurrent players and review totals for any AppID?",
    faqA: "Query /api/steam/app?appid=2379780 ($0.005 Base USDC) or use npx -y github:gewenbo01-debug/steampulse-x402 --app 2379780 to combine live CCU with recommendation count and pricing data.",
    bodyParagraphs: [
      "Tracking live player counts alongside total review velocity reveals which indie releases are retaining players after launch week versus fading after streamer spikes.",
      "Our /api/steam/app endpoint pairs live GetNumberOfCurrentPlayers data with full appdetails metadata in one request.",
    ],
  },
  {
    slug: "steam-regional-pricing-parity-checker",
    title: "Steam Regional Pricing Parity Audit (USD vs CNY vs JPY vs EUR)",
    description:
      "Compare Steam store prices across US, China, Japan, and Europe to spot arbitrage gaps or mispriced indie launch tiers.",
    keyword: "steam regional pricing api",
    faqQ: "Why should indie game studios audit Steam regional pricing parity before launch?",
    faqA: "Misaligned regional prices leave 20-40% of international revenue on the table or price out local markets. /api/steam/app compares US, CN, JP, and DE storefronts in parallel.",
    bodyParagraphs: [
      "Valve updates recommended regional price matrices periodically, yet many studio catalogs drift far above or below purchasing-power parity.",
      "SteamPulse checks live US, CN, JP, and DE Steam storefronts concurrently and reports exact local currency prices alongside USD discount parity.",
    ],
  },
  {
    slug: "steam-specials-top-sellers-deals-feed",
    title: "Steam Specials, Top Sellers & New Releases JSON Feed for Deal Bots",
    description:
      "Filter live Steam featured specials, top sellers, and new releases by minimum discount percentage and maximum USD budget.",
    keyword: "steam deals specials json api",
    faqQ: "How can deal bots monitor Steam specials and top sellers programmatically?",
    faqA: "Call /api/steam/deals?category=specials&minDiscount=40&maxPriceUsd=20 ($0.003 Base USDC) or MCP tool get_steam_deals_feed to retrieve normalized discount percentages and savings.",
    bodyParagraphs: [
      "Game deal newsletters, Discord bots, and price-alert agents need clean numeric originalUsd, finalUsd, and discountPercent fields instead of parsing store HTML.",
      "SteamPulse /api/steam/deals filters live Steam featured categories in under 200ms with deterministic sorting.",
    ],
  },
  {
    slug: "steam-mcp-server-claude-cursor",
    title: "Connecting Claude, Cursor & LangGraph to Steam Catalog Data via MCP",
    description:
      "Plug in 4 read-only annotated MCP tools for Steam game search, CCU audits, regional pricing, and live deal feeds over Streamable HTTP or local stdio.",
    keyword: "steam mcp server",
    faqQ: "Can I run SteamPulse MCP locally without paying per API call?",
    faqA: "Yes. Run npx -y github:gewenbo01-debug/steampulse-x402 --stdio for zero-cost local stdio MCP tools, or connect directly to https://steam.psyverse.fun/mcp.",
    bodyParagraphs: [
      "Game studios, market researchers, and AI shopping assistants can query live Steam store facts directly inside Claude Desktop or Cursor.",
      "Every MCP tool includes full readOnlyHint annotations and strict additionalProperties: false schemas.",
    ],
  },
];
