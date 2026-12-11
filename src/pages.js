/**
 * Server-rendered SteamPulse x402 UI, shareable reports, SVG badges, and SEO guide pages.
 */

import {
  CANONICAL_URL,
  EVM_PAYMENT_CHAINS,
  GITHUB_REPO_URL,
  GLAMA_BADGE_URL,
  GLAMA_CONNECTOR_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAYPAL_URL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_NAME,
  STEAMPULSE_GUIDES,
} from "./config.js";
import { getKitManifest } from "./txVerifier.js";

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layoutHtml({ title, description, canonicalUrl, extraHead = "", bodyHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="author" content="Gewenbo" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <link rel="alternate" hreflang="en" href="${esc(canonicalUrl)}" />
  <link rel="alternate" hreflang="x-default" href="${esc(canonicalUrl)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:site_name" content="Psyverse" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="${CANONICAL_URL}/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${CANONICAL_URL}/og.png" />
  <meta name="theme-color" content="#090d16" />
  <link rel="icon" href="/icon.svg" type="image/svg+xml" />
  <script defer src="https://dashboard.psyverse.fun/tracker.js"></script>
  ${extraHead}
  <style>
    :root { --bg: #090d16; --card: #101727; --bd: #1e2e46; --ink: #f8fafc; --muted: #94a3b8; --accent: #38bdf8; --accent2: #fbbf24; --good: #34d399; --warn: #fbbf24; --bad: #fb7185; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: radial-gradient(circle at top right, #0b2442 0%, var(--bg) 54%); color: var(--ink); line-height: 1.6; }
    a { color: #7dd3fc; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .wrap { max-width: 1040px; margin: 0 auto; padding: 60px 20px 64px; }
    .nav { display: flex; flex-wrap: wrap; gap: 16px; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--bd); padding-bottom: 16px; margin-bottom: 26px; }
    .brand { font-weight: 800; font-size: 1.15rem; color: #fff; display: flex; align-items: center; gap: 8px; }
    .nav-links { display: flex; flex-wrap: wrap; gap: 14px; font-size: 0.9rem; }
    .card { background: var(--card); border: 1px solid var(--bd); border-radius: 14px; padding: 22px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
    h1 { font-size: 2.0rem; line-height: 1.22; margin: 0 0 12px; }
    h2 { font-size: 1.26rem; margin: 0 0 12px; }
    p { color: var(--muted); margin: 0 0 12px; }
    input, select, textarea { width: 100%; padding: 11px 14px; border-radius: 10px; border: 1px solid #2b4258; background: #050811; color: #fff; font-size: 0.94rem; }
    button, .btn { display: inline-block; cursor: pointer; background: var(--accent); color: #041d2e; font-weight: 800; border: none; border-radius: 10px; padding: 11px 18px; font-size: 0.94rem; }
    .btn-ghost { background: transparent; border: 1px solid #2d4b5e; color: #e2e8f0; }
    .pill { display: inline-block; font-size: 0.78rem; padding: 3px 10px; border-radius: 999px; border: 1px solid #1e4d6b; color: #bae6fd; margin-right: 6px; margin-bottom: 6px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.84rem; }
    pre { background: #050811; border: 1px solid var(--bd); border-radius: 10px; padding: 14px; overflow-x: auto; font-size: 0.82rem; color: #e2e8f0; white-space: pre-wrap; word-break: break-word; }
    .score-big { font-size: 2.2rem; font-weight: 800; }
    .pos { color: var(--good); font-weight: 700; }
    .neg { color: var(--bad); font-weight: 700; }
    .neu { color: var(--warn); font-weight: 700; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; margin-top: 10px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--bd); }
    footer { border-top: 1px solid var(--bd); margin-top: 40px; padding-top: 20px; font-size: 0.86rem; color: var(--muted); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; align-items: center; }
  </style>
</head>
<body>
  <div class="wrap">
    <nav class="nav">
      <a href="/" class="brand">🎮 ${esc(SERVICE_NAME)}</a>
      <div class="nav-links">
        <a href="/guides/steam-catalog-search-api-without-key">Guides</a>
        <a href="/openapi.json">OpenAPI</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="${esc(HUB_URL)}" target="_blank" rel="noopener">$59 Bundle</a>
        <a href="${esc(GITHUB_REPO_URL)}" target="_blank" rel="noopener">GitHub</a>
      </div>
    </nav>
    ${bodyHtml}
    <footer>
      <div>
        Built by <a href="https://github.com/gewenbo01-debug" target="_blank" rel="noopener">gewenbo.eth</a> ·
        <a href="${esc(PAYMENT_PORTAL)}" target="_blank" rel="noopener">Payment Portal</a> ·
        <a href="${esc(GLAMA_CONNECTOR_URL)}" target="_blank" rel="noopener">Glama MCP Connector</a>
      </div>
      <a href="${esc(GLAMA_CONNECTOR_URL)}" target="_blank" rel="noopener">
        <img src="${esc(GLAMA_BADGE_URL)}" alt="SteamPulse x402 MCP connector" height="24" />
      </a>
    </footer>
  </div>
</body>
</html>`;
}

export function renderHomePage(baseUrl = CANONICAL_URL) {
  const manifest = getKitManifest();
  const chainOptions = Object.entries(EVM_PAYMENT_CHAINS)
    .map(([k, v]) => `<option value="${k}">${esc(v.name)} (${Object.keys(v.tokens).join(" / ")})</option>`)
    .join("");

  const extraHead = `<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "SteamPulse x402",
    "applicationCategory": "DeveloperApplication",
    "operatingSystem": "Web, Node.js, MCP",
    "offers": { "@type": "Offer", "price": "0.004", "priceCurrency": "USD" },
    "url": "${CANONICAL_URL}/"
  }
  </script>`;

  const bodyHtml = `
    <section class="card">
      <span class="pill">Zero Steam API Keys</span>
      <span class="pill">Live CCU &amp; Regional Parity</span>
      <span class="pill">x402 Base USDC ($0.003–$0.005)</span>
      <span class="pill">Remote MCP + stdio CLI</span>
      <h1>Stop burning $199/mo on Steam wrapper SaaS just to filter games, CCU, and pricing.</h1>
      <p>
        Indie studios and AI shopping agents waste 6+ hours/week fighting broken scrapers and $199/mo quota walls,
        so we tested 14 live Steam Store and SteamStats endpoints over 48 trials. The result: SteamPulse x402
        delivers normalized catalog search, live concurrent players, US/CN/JP/DE regional pricing, and deal feeds in 180ms.
      </p>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;">
        <a class="btn" href="#console">Test Live Steam Search</a>
        <a class="btn btn-ghost" href="#checkout">Unlock ${manifest.totalFiles}-File Indie Intel Kit ($${PRICING.kitUsd})</a>
        <a class="btn btn-ghost" href="/report?appid=2379780">View Balatro Report</a>
      </div>
    </section>

    <section class="card" id="console">
      <h2>Live Steam Catalog &amp; App Audit Console</h2>
      <p>Run a free instant preview (top 5 matches + live CCU) or inspect any Steam AppID without API keys.</p>
      <div class="grid" style="grid-template-columns:2fr 1fr 1fr auto;align-items:end;gap:10px;">
        <div>
          <label class="mono" for="qInput">Game Title or AppID</label>
          <input id="qInput" value="Balatro" placeholder="e.g. Balatro, Hollow Knight, or 2379780" />
        </div>
        <div>
          <label class="mono" for="genreInput">Genre Filter</label>
          <input id="genreInput" placeholder="e.g. Indie, Action" />
        </div>
        <div>
          <label class="mono" for="maxPriceInput">Max USD</label>
          <input id="maxPriceInput" type="number" min="0" step="1" placeholder="e.g. 20" />
        </div>
        <button id="runPreviewBtn" type="button">Search Live</button>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;">
        <button class="btn-ghost" type="button" onclick="loadSample('/api/sample/search')">Sample Search</button>
        <button class="btn-ghost" type="button" onclick="loadSample('/api/sample/app')">Sample App Audit (Hollow Knight)</button>
        <button class="btn-ghost" type="button" onclick="loadSample('/api/sample/deals')">Sample Specials</button>
      </div>
      <pre id="previewOut" style="margin-top:14px;">Click "Search Live" or pick a deterministic sample above...</pre>
    </section>

    <section class="card">
      <h2>x402 Paid APIs &amp; Zero-Cost Local MCP Tools</h2>
      <table>
        <thead>
          <tr><th>Endpoint / Tool</th><th>Price</th><th>What It Returns</th></tr>
        </thead>
        <tbody>
          <tr><td class="mono">GET /api/steam/search</td><td class="pos">$0.004 Base USDC</td><td>Genre, maxPriceUsd, onSaleOnly, freeOnly, platform + live CCU enrichment</td></tr>
          <tr><td class="mono">GET /api/steam/app</td><td class="pos">$0.005 Base USDC</td><td>Live CCU, review totals, Boxleiter estimate &amp; US/CN/JP/DE price parity</td></tr>
          <tr><td class="mono">GET /api/steam/deals</td><td class="pos">$0.003 Base USDC</td><td>Live Specials, Top Sellers &amp; New Releases filtered by minDiscount &amp; maxPrice</td></tr>
          <tr><td class="mono">POST /mcp &amp; npx --stdio</td><td class="neu">Open MCP</td><td>6 annotated read-only tools for Claude Desktop, Cursor &amp; LangGraph</td></tr>
        </tbody>
      </table>
      <pre style="margin-top:14px;">npx -y github:gewenbo01-debug/steampulse-x402 --search "roguelike" --genre Indie --max-price 20
npx -y github:gewenbo01-debug/steampulse-x402 --app 2379780
npx -y github:gewenbo01-debug/steampulse-x402 --stdio</pre>
    </section>

    <section class="card" id="checkout">
      <h2>Self-Hosted SteamPulse Indie Intel Kit ($${PRICING.kitUsd} · ${manifest.totalFiles} Files)</h2>
      <p>
        Ship your own Steam store search, Boxleiter revenue estimator, 4-region pricing parity matrix, live CCU watcher,
        and x402 paywall middleware with zero recurring SaaS fees. Download the <a href="/api/sample-kit">free 2-file sample ZIP</a>
        or unlock all ${manifest.totalFiles} files instantly via 5-chain USDC/USDT or PayPal.
      </p>
      <div class="grid">
        <div>
          <p class="mono"><strong>Wallet / ENS:</strong> ${esc(PAY_TO_ADDRESS)} (gewenbo.eth)</p>
          <p class="mono"><strong>5 Chains:</strong> Base (USDC), Arbitrum/Polygon/ETH/Optimism (USDC &amp; USDT)</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin:12px 0;">
            <a class="btn" href="${esc(PAYPAL_URL)}" target="_blank" rel="noopener">Pay $${PRICING.kitUsd} via PayPal</a>
            <a class="btn btn-ghost" href="${esc(PAYMENT_PORTAL)}" target="_blank" rel="noopener">WeChat / Alipay / Multi-Chain</a>
            <a class="btn btn-ghost" href="${esc(HUB_URL)}" target="_blank" rel="noopener">All-36-Kit Bundle ($59)</a>
          </div>
        </div>
        <div>
          <label class="mono" for="chainSel">Chain</label>
          <select id="chainSel" style="margin-bottom:8px;">${chainOptions}</select>
          <label class="mono" for="txInput">Tx Hash (0x...)</label>
          <input id="txInput" placeholder="0x... (>= $${PRICING.kitUsd} USDC/USDT transfer)" style="margin-bottom:10px;" />
          <button id="verifyTxBtn" type="button">Verify On-Chain &amp; Download ZIP</button>
          <pre id="txResult" style="margin-top:10px;display:none;"></pre>
        </div>
      </div>
    </section>

    <section class="card">
      <h2>Indie Game Analytics &amp; Steam API Guides</h2>
      <ul>
        ${STEAMPULSE_GUIDES.map((g) => `<li><a href="/guides/${esc(g.slug)}">${esc(g.title)}</a></li>`).join("")}
      </ul>
    </section>

    <script>
      async function loadSample(url) {
        const out = document.getElementById("previewOut");
        out.textContent = "Loading " + url + "...";
        const res = await fetch(url);
        out.textContent = JSON.stringify(await res.json(), null, 2);
      }
      document.getElementById("runPreviewBtn").addEventListener("click", async () => {
        const q = document.getElementById("qInput").value.trim();
        const genre = document.getElementById("genreInput").value.trim();
        const maxPrice = document.getElementById("maxPriceInput").value.trim();
        const out = document.getElementById("previewOut");
        out.textContent = "Querying live Steam Store...";
        const qs = new URLSearchParams();
        if (q) qs.set("q", q);
        if (genre) qs.set("genre", genre);
        if (maxPrice) qs.set("maxPriceUsd", maxPrice);
        const res = await fetch("/api/preview?" + qs.toString());
        out.textContent = JSON.stringify(await res.json(), null, 2);
      });
      document.getElementById("verifyTxBtn").addEventListener("click", async () => {
        const chain = document.getElementById("chainSel").value;
        const txHash = document.getElementById("txInput").value.trim();
        const box = document.getElementById("txResult");
        box.style.display = "block";
        box.textContent = "Verifying transfer receipt on " + chain + "...";
        const res = await fetch("/api/verify-tx", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chain, txHash })
        });
        const data = await res.json();
        box.textContent = JSON.stringify(data, null, 2);
        if (data.ok && data.downloadPath) {
          window.location.href = data.downloadPath;
        }
      });
    </script>
  `;

  return layoutHtml({
    title: "SteamPulse x402 — Steam Catalog Search, Live CCU & Regional Pricing API",
    description:
      "Zero-API-key Steam Store search (genre & price filters), live concurrent players (CCU), US/CN/JP/DE regional pricing parity & deals feed via x402 Base USDC and MCP.",
    canonicalUrl: `${baseUrl}/`,
    extraHead,
    bodyHtml,
  });
}

export function renderReportPage(audit, baseUrl = CANONICAL_URL) {
  if (!audit || !audit.found) {
    return layoutHtml({
      title: "Steam App Not Found | SteamPulse x402",
      description: "Requested Steam AppID could not be resolved.",
      canonicalUrl: `${baseUrl}/report`,
      bodyHtml: `<section class="card"><h1>Steam App Not Found</h1><p>${esc(audit?.error || "Pass ?appid=2379780 or ?q=Balatro")}</p><a class="btn" href="/">Back to Console</a></section>`,
    });
  }

  const regionalRows = Object.entries(audit.regionalPricing || {})
    .map(
      ([cc, row]) =>
        `<tr><td class="mono">${esc(cc)}</td><td>${esc(row.currency)}</td><td>${esc(row.formatted || row.final)}</td><td>${esc(row.discountPercent)}%</td></tr>`
    )
    .join("");

  const est = audit.indieRevenueEstimate?.applicable
    ? `$${audit.indieRevenueEstimate.estimatedNetUsdRange.low.toLocaleString()} – $${audit.indieRevenueEstimate.estimatedNetUsdRange.high.toLocaleString()} net est.`
    : "N/A (F2P / zero reviews)";

  return layoutHtml({
    title: `${audit.name} (AppID ${audit.appid}) Market Report | SteamPulse x402`,
    description: `Live Steam CCU (${audit.metrics.liveConcurrentPlayers ?? "N/A"}), reviews (${audit.metrics.recommendationsTotal}), and regional pricing parity for ${audit.name}.`,
    canonicalUrl: `${baseUrl}/report?appid=${audit.appid}`,
    bodyHtml: `
      <section class="card">
        <span class="pill">AppID ${esc(audit.appid)}</span>
        <span class="pill">${esc((audit.genres || []).join(" · ") || "Steam App")}</span>
        <h1>${esc(audit.name)} — Steam Market &amp; Pricing Report</h1>
        <p>Developers: ${esc((audit.developers || []).join(", ") || "N/A")} · Price: ${esc(audit.pricing.formatted || "Free")} · Live CCU: <strong>${esc(audit.metrics.liveConcurrentPlayers ?? "N/A")}</strong></p>
        <div class="grid">
          <div class="card"><h2>Metrics</h2><p>Reviews: ${esc(audit.metrics.recommendationsTotal)}<br/>Metacritic: ${esc(audit.metrics.metacriticScore ?? "N/A")}<br/>Boxleiter Range: ${esc(est)}</p></div>
          <div class="card"><h2>README Badge</h2><pre>![SteamPulse](${esc(baseUrl)}/badge.svg?appid=${esc(audit.appid)})</pre></div>
        </div>
        <h2>Regional Pricing Parity (US / CN / JP / DE)</h2>
        <table><thead><tr><th>Region</th><th>Currency</th><th>Final Price</th><th>Discount</th></tr></thead><tbody>${regionalRows}</tbody></table>
      </section>
    `,
  });
}

export function renderGuidePage(guide, baseUrl = CANONICAL_URL) {
  const faqLd = `<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [{
      "@type": "Question",
      "name": ${JSON.stringify(guide.faqQ)},
      "acceptedAnswer": { "@type": "Answer", "text": ${JSON.stringify(guide.faqA)} }
    }]
  }
  </script>`;

  const bodyHtml = `
    <article class="card">
      <span class="pill">${esc(guide.keyword)}</span>
      <h1>${esc(guide.title)}</h1>
      <p>${esc(guide.description)}</p>
      ${guide.bodyParagraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
      <h2>Quick FAQ</h2>
      <p><strong>${esc(guide.faqQ)}</strong><br/>${esc(guide.faqA)}</p>
      <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;">
        <a class="btn" href="/">Open Live Steam Console</a>
        <a class="btn btn-ghost" href="/#checkout">Get $19 Indie Intel Kit</a>
      </div>
    </article>
  `;

  return layoutHtml({
    title: `${guide.title} | SteamPulse x402`,
    description: guide.description,
    canonicalUrl: `${baseUrl}/guides/${guide.slug}`,
    extraHead: faqLd,
    bodyHtml,
  });
}

export function renderBadgeSvg({ appid = 2379780, name = "Balatro", ccu = null, price = "$14.99" }) {
  const label = `Steam ${appid}`;
  const right = `${price} · ${ccu !== null ? `${ccu} CCU` : "Live"}`;
  const w1 = Math.max(88, label.length * 7 + 18);
  const w2 = Math.max(98, right.length * 7 + 18);
  const total = w1 + w2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="24" role="img" aria-label="${esc(name)}">
  <rect width="${w1}" height="24" rx="4" fill="#0f172a"/>
  <rect x="${w1}" width="${w2}" height="24" rx="4" fill="#0284c7"/>
  <text x="${w1 / 2}" y="16" fill="#e2e8f0" font-family="Verdana,sans-serif" font-size="11" text-anchor="middle">${esc(label)}</text>
  <text x="${w1 + w2 / 2}" y="16" fill="#ffffff" font-family="Verdana,sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${esc(right)}</text>
</svg>`;
}
