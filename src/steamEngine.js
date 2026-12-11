/**
 * Zero-API-key Steam Store Catalog Search, Live CCU, Deals & Regional Pricing Parity Engine.
 */

import crypto from "node:crypto";

const CACHE = new Map();

function getCached(key) {
  const hit = CACHE.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    CACHE.delete(key);
    return null;
  }
  return hit.value;
}

function setCached(key, value, ttlMs) {
  CACHE.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

export function clearSteamCache() {
  CACHE.clear();
}

export function sha256Receipt(payload, source) {
  const canonical = JSON.stringify(payload);
  const hash = crypto.createHash("sha256").update(canonical).digest("hex");
  return {
    factsHash: `sha256:${hash}`,
    source,
    computedAt: new Date().toISOString(),
  };
}

export function normalizeCountryCode(cc = "US") {
  const clean = String(cc || "US").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(clean) ? clean : "US";
}

export function parseBoolFlag(val) {
  if (typeof val === "boolean") return val;
  const s = String(val ?? "").trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes";
}

export function validateSearchParams(params = {}) {
  const query = String(params.query ?? params.q ?? "").trim();
  const genre = String(params.genre ?? "").trim();
  if (query.length > 120) return "Query must be <= 120 characters.";
  if (genre.length > 60) return "Genre must be <= 60 characters.";
  if (params.maxPriceUsd !== undefined && params.maxPriceUsd !== "" && params.maxPriceUsd !== null) {
    const p = Number(params.maxPriceUsd);
    if (!Number.isFinite(p) || p < 0 || p > 1000) {
      return "maxPriceUsd must be a number between 0 and 1000.";
    }
  }
  if (params.minMetascore !== undefined && params.minMetascore !== "" && params.minMetascore !== null) {
    const m = Number(params.minMetascore);
    if (!Number.isFinite(m) || m < 0 || m > 100) {
      return "minMetascore must be a number between 0 and 100.";
    }
  }
  if (params.platform) {
    const p = String(params.platform).trim().toLowerCase();
    if (!["windows", "mac", "linux"].includes(p)) {
      return "platform must be one of: windows, mac, linux.";
    }
  }
  return null;
}

export function validateAppParams(params = {}) {
  const appidRaw = params.appid ?? params.appId ?? "";
  const query = String(params.query ?? params.q ?? "").trim();
  if (!appidRaw && !query) {
    return "Provide either `appid` (numeric Steam AppID, e.g. 2379780) or `query` (game title).";
  }
  if (appidRaw !== "" && appidRaw !== undefined && appidRaw !== null) {
    const n = Number(appidRaw);
    if (!Number.isInteger(n) || n <= 0 || n > 999999999) {
      return "Invalid `appid`: expected positive integer Steam AppID.";
    }
  }
  if (query.length > 120) return "Query must be <= 120 characters.";
  return null;
}

export function validateDealsParams(params = {}) {
  const category = String(params.category || "specials").trim().toLowerCase();
  if (!["specials", "top_sellers", "new_releases", "coming_soon", "all"].includes(category)) {
    return "category must be one of: specials, top_sellers, new_releases, coming_soon, all.";
  }
  if (params.minDiscount !== undefined && params.minDiscount !== "") {
    const d = Number(params.minDiscount);
    if (!Number.isFinite(d) || d < 0 || d > 99) {
      return "minDiscount must be between 0 and 99.";
    }
  }
  if (params.maxPriceUsd !== undefined && params.maxPriceUsd !== "") {
    const p = Number(params.maxPriceUsd);
    if (!Number.isFinite(p) || p < 0 || p > 1000) {
      return "maxPriceUsd must be between 0 and 1000.";
    }
  }
  return null;
}

async function fetchJsonWithTimeout(url, fetcher = fetch, timeoutMs = 4800) {
  const res = await fetcher(url, {
    headers: {
      "User-Agent": "SteamPulse-x402/1.0 (+https://steam.psyverse.fun)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Steam upstream HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

function centsToAmount(cents) {
  if (typeof cents !== "number" || !Number.isFinite(cents)) return null;
  return Number((cents / 100).toFixed(2));
}

function computeDiscountPct(initialCents, finalCents) {
  if (!initialCents || initialCents <= 0 || typeof finalCents !== "number") return 0;
  if (finalCents >= initialCents) return 0;
  return Math.round(((initialCents - finalCents) / initialCents) * 100);
}

export function estimateBoxleiterRevenue({ recommendationsTotal, unitPriceUsd }) {
  const reviews = Number(recommendationsTotal || 0);
  const price = Number(unitPriceUsd || 0);
  if (!Number.isFinite(reviews) || reviews <= 0 || !Number.isFinite(price) || price <= 0) {
    return {
      isEstimate: true,
      applicable: false,
      note: "Not applicable for free-to-play or zero-review titles.",
    };
  }
  // Standard Boxleiter indie heuristic: 30x-55x reviews to units; net assumes ~70% after Steam 30% cut & regional/discount mix (~0.75 effective price factor)
  const unitsLow = Math.round(reviews * 30);
  const unitsMid = Math.round(reviews * 42);
  const unitsHigh = Math.round(reviews * 55);
  const effectiveNetPerUnit = price * 0.75 * 0.7;
  return {
    isEstimate: true,
    applicable: true,
    reviewsSampled: reviews,
    estimatedUnitsRange: { low: unitsLow, mid: unitsMid, high: unitsHigh },
    estimatedNetUsdRange: {
      low: Math.round(unitsLow * effectiveNetPerUnit),
      mid: Math.round(unitsMid * effectiveNetPerUnit),
      high: Math.round(unitsHigh * effectiveNetPerUnit),
    },
    methodology: "Boxleiter heuristic (30x-55x review multiplier, 0.75 regional/sale factor, 0.70 net after Steam cut).",
  };
}

async function getAppDetailsCached(appid, cc = "US", fetcher = fetch, filters = "") {
  const key = `appdetails:${appid}:${cc}:${filters}`;
  const cached = getCached(key);
  if (cached) return { data: cached, cacheHit: true };
  const filterParam = filters ? `&filters=${encodeURIComponent(filters)}` : "";
  const url = `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=${cc}&l=english${filterParam}`;
  const json = await fetchJsonWithTimeout(url, fetcher);
  const entry = json?.[String(appid)];
  const data = entry?.success ? entry.data : null;
  if (data) setCached(key, data, 180_000);
  return { data, cacheHit: false };
}

async function getCurrentPlayersCached(appid, fetcher = fetch) {
  const key = `ccu:${appid}`;
  const cached = getCached(key);
  if (cached !== null) return cached;
  try {
    const url = `https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${appid}`;
    const json = await fetchJsonWithTimeout(url, fetcher, 3500);
    const count = json?.response?.result === 1 ? Number(json.response.player_count || 0) : null;
    if (count !== null) setCached(key, count, 90_000);
    return count;
  } catch {
    return null;
  }
}

async function getFeaturedCategoriesCached(cc = "US", fetcher = fetch) {
  const key = `featured:${cc}`;
  const cached = getCached(key);
  if (cached) return { data: cached, cacheHit: true };
  const url = `https://store.steampowered.com/api/featuredcategories/?cc=${cc}&l=english`;
  const data = await fetchJsonWithTimeout(url, fetcher);
  setCached(key, data, 120_000);
  return { data, cacheHit: false };
}

export async function searchSteamCatalog({
  query = "",
  genre = "",
  maxPriceUsd = null,
  onSaleOnly = false,
  freeOnly = false,
  platform = "",
  minMetascore = null,
  cc = "US",
  limit = 10,
  enrichDetails = true,
  fetcher = fetch,
} = {}) {
  const normCc = normalizeCountryCode(cc);
  const cleanQuery = String(query || "").trim();
  const cleanGenre = String(genre || "").trim().toLowerCase();
  const cleanPlatform = String(platform || "").trim().toLowerCase();
  const maxPrice = maxPriceUsd !== null && maxPriceUsd !== "" ? Number(maxPriceUsd) : null;
  const minMeta = minMetascore !== null && minMetascore !== "" ? Number(minMetascore) : null;
  const safeLimit = Math.max(1, Math.min(25, Number(limit || 10)));

  let rawItems = [];
  let sourceUrl = "";
  let cacheHit = false;

  if (cleanQuery) {
    const cacheKey = `search:${cleanQuery.toLowerCase()}:${normCc}`;
    const cached = getCached(cacheKey);
    sourceUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(cleanQuery)}&l=english&cc=${normCc}`;
    if (cached) {
      rawItems = cached;
      cacheHit = true;
    } else {
      const json = await fetchJsonWithTimeout(sourceUrl, fetcher);
      rawItems = Array.isArray(json?.items) ? json.items : [];
      setCached(cacheKey, rawItems, 120_000);
    }
  } else {
    const featured = await getFeaturedCategoriesCached(normCc, fetcher);
    cacheHit = featured.cacheHit;
    sourceUrl = `https://store.steampowered.com/api/featuredcategories/?cc=${normCc}&l=english`;
    const buckets = [
      ...(featured.data?.top_sellers?.items || []),
      ...(featured.data?.specials?.items || []),
      ...(featured.data?.new_releases?.items || []),
    ];
    const seen = new Set();
    for (const it of buckets) {
      if (!it?.id || seen.has(it.id)) continue;
      seen.add(it.id);
      rawItems.push({
        id: it.id,
        name: it.name,
        price: {
          currency: it.currency || (normCc === "US" ? "USD" : normCc),
          initial: it.original_price ?? 0,
          final: it.final_price ?? 0,
        },
        discount_percent: it.discount_percent ?? 0,
        tiny_image: it.small_capsule_image || it.header_image || "",
        platforms: {
          windows: Boolean(it.windows_available),
          mac: Boolean(it.mac_available),
          linux: Boolean(it.linux_available),
        },
      });
    }
  }

  let normalized = rawItems.map((it) => {
    const initialCents = typeof it.price?.initial === "number" ? it.price.initial : 0;
    const finalCents = typeof it.price?.final === "number" ? it.price.final : initialCents;
    const discountPct =
      typeof it.discount_percent === "number"
        ? it.discount_percent
        : computeDiscountPct(initialCents, finalCents);
    const isFree = finalCents === 0 && initialCents === 0;
    const metascoreNum = it.metascore ? Number(it.metascore) : null;
    return {
      appid: Number(it.id),
      name: it.name,
      storeUrl: `https://store.steampowered.com/app/${it.id}`,
      currency: it.price?.currency || (normCc === "US" ? "USD" : normCc),
      initialPrice: centsToAmount(initialCents),
      finalPrice: centsToAmount(finalCents),
      discountPercent: discountPct,
      isFree,
      metascore: Number.isFinite(metascoreNum) ? metascoreNum : null,
      platforms: it.platforms || { windows: true, mac: false, linux: false },
      capsuleImage: it.tiny_image || null,
      genres: [],
      developers: [],
      releaseDate: null,
      recommendationsTotal: null,
      liveCcu: null,
    };
  });

  // Pre-filter cheap fields before enrichment
  normalized = normalized.filter((item) => {
    if (freeOnly && !item.isFree) return false;
    if (onSaleOnly && item.discountPercent <= 0) return false;
    if (maxPrice !== null && item.finalPrice !== null && item.finalPrice > maxPrice) return false;
    if (minMeta !== null && (item.metascore === null || item.metascore < minMeta)) return false;
    if (cleanPlatform && !item.platforms?.[cleanPlatform]) return false;
    return true;
  });

  const enrichCount = enrichDetails ? Math.min(normalized.length, cleanGenre ? 10 : Math.min(safeLimit, 6)) : 0;
  if (enrichCount > 0) {
    const slice = normalized.slice(0, enrichCount);
    await Promise.allSettled(
      slice.map(async (item, idx) => {
        const [detailsRes, ccuRes] = await Promise.allSettled([
          getAppDetailsCached(item.appid, normCc, fetcher),
          idx < 5 ? getCurrentPlayersCached(item.appid, fetcher) : Promise.resolve(null),
        ]);
        if (detailsRes.status === "fulfilled" && detailsRes.value?.data) {
          const d = detailsRes.value.data;
          item.genres = (d.genres || []).map((g) => g.description).filter(Boolean);
          item.developers = d.developers || [];
          item.releaseDate = d.release_date?.date || null;
          item.recommendationsTotal = d.recommendations?.total ?? null;
          if (d.is_free) {
            item.isFree = true;
            item.finalPrice = 0;
            item.initialPrice = 0;
          } else if (d.price_overview) {
            item.currency = d.price_overview.currency || item.currency;
            item.initialPrice = centsToAmount(d.price_overview.initial);
            item.finalPrice = centsToAmount(d.price_overview.final);
            item.discountPercent = d.price_overview.discount_percent ?? item.discountPercent;
          }
          if (d.metacritic?.score) {
            item.metascore = d.metacritic.score;
          }
        }
        if (ccuRes.status === "fulfilled" && ccuRes.value !== null) {
          item.liveCcu = ccuRes.value;
        }
      })
    );
  }

  if (cleanGenre) {
    normalized = normalized.filter((item) =>
      item.genres.some((g) => g.toLowerCase().includes(cleanGenre))
    );
  }

  const results = normalized.slice(0, safeLimit);
  const summary = {
    query: cleanQuery || "(featured)",
    country: normCc,
    filters: {
      genre: genre || null,
      maxPriceUsd: maxPrice,
      onSaleOnly: Boolean(onSaleOnly),
      freeOnly: Boolean(freeOnly),
      platform: cleanPlatform || null,
      minMetascore: minMeta,
    },
    totalMatched: normalized.length,
    returned: results.length,
    cacheHit,
    results,
  };

  return {
    service: "steampulse-x402",
    endpoint: "/api/steam/search",
    ...summary,
    auditReceipt: sha256Receipt(
      { query: summary.query, country: normCc, appids: results.map((r) => r.appid) },
      sourceUrl
    ),
  };
}

export async function auditSteamApp({
  appid = null,
  query = "",
  cc = "US",
  includeRegionalParity = true,
  fetcher = fetch,
} = {}) {
  const normCc = normalizeCountryCode(cc);
  let targetAppId = appid ? Number(appid) : null;
  let resolvedVia = "appid";

  if (!targetAppId && query) {
    const search = await searchSteamCatalog({
      query,
      cc: normCc,
      limit: 3,
      enrichDetails: false,
      fetcher,
    });
    if (!search.results.length) {
      return {
        found: false,
        error: `No Steam app matched query "${query}".`,
      };
    }
    targetAppId = search.results[0].appid;
    resolvedVia = `query:${query}`;
  }

  const regions = includeRegionalParity
    ? Array.from(new Set([normCc, "US", "CN", "JP", "DE"])).slice(0, 5)
    : [normCc];

  const [primaryRes, ccuCount, ...regionalResults] = await Promise.all([
    getAppDetailsCached(targetAppId, normCc, fetcher),
    getCurrentPlayersCached(targetAppId, fetcher),
    ...regions
      .filter((r) => r !== normCc)
      .map(async (r) => ({
        cc: r,
        res: await getAppDetailsCached(targetAppId, r, fetcher, "price_overview").catch(() => ({ data: null })),
      })),
  ]);

  const d = primaryRes?.data;
  if (!d) {
    return {
      found: false,
      appid: targetAppId,
      error: `Steam AppID ${targetAppId} not found or restricted in store region ${normCc}.`,
    };
  }

  const po = d.price_overview || null;
  const priceUsd = d.is_free ? 0 : po ? centsToAmount(po.final) : null;
  const initialUsd = d.is_free ? 0 : po ? centsToAmount(po.initial) : null;

  const regionalPricing = {};
  if (d.is_free) {
    regionalPricing[normCc] = { currency: "FREE", final: 0, discountPercent: 0 };
  } else if (po) {
    regionalPricing[normCc] = {
      currency: po.currency,
      initial: centsToAmount(po.initial),
      final: centsToAmount(po.final),
      formatted: po.final_formatted,
      discountPercent: po.discount_percent || 0,
    };
  }
  for (const reg of regionalResults) {
    const rpo = reg.res?.data?.price_overview;
    if (rpo) {
      regionalPricing[reg.cc] = {
        currency: rpo.currency,
        initial: centsToAmount(rpo.initial),
        final: centsToAmount(rpo.final),
        formatted: rpo.final_formatted,
        discountPercent: rpo.discount_percent || 0,
      };
    }
  }

  const recommendationsTotal = d.recommendations?.total ?? 0;
  const usFinal = regionalPricing.US?.final ?? priceUsd;
  const revenueEstimate = estimateBoxleiterRevenue({
    recommendationsTotal,
    unitPriceUsd: d.is_free ? 0 : regionalPricing.US?.initial ?? initialUsd ?? usFinal,
  });

  const result = {
    found: true,
    service: "steampulse-x402",
    endpoint: "/api/steam/app",
    resolvedVia,
    appid: d.steam_appid || targetAppId,
    name: d.name,
    type: d.type,
    storeUrl: `https://store.steampowered.com/app/${d.steam_appid || targetAppId}`,
    headerImage: d.header_image || null,
    shortDescription: d.short_description || "",
    developers: d.developers || [],
    publishers: d.publishers || [],
    releaseDate: d.release_date || null,
    isFree: Boolean(d.is_free),
    pricing: {
      country: normCc,
      currency: po?.currency || (d.is_free ? "FREE" : normCc),
      initial: initialUsd,
      final: priceUsd,
      discountPercent: po?.discount_percent || 0,
      formatted: d.is_free ? "Free" : po?.final_formatted || null,
    },
    regionalPricing,
    metrics: {
      liveConcurrentPlayers: ccuCount,
      recommendationsTotal,
      metacriticScore: d.metacritic?.score ?? null,
      dlcCount: Array.isArray(d.dlc) ? d.dlc.length : 0,
      platforms: d.platforms || {},
    },
    genres: (d.genres || []).map((g) => g.description),
    categories: (d.categories || []).map((c) => c.description).slice(0, 10),
    indieRevenueEstimate: revenueEstimate,
  };

  result.auditReceipt = sha256Receipt(
    {
      appid: result.appid,
      ccu: ccuCount,
      recommendationsTotal,
      finalPrice: priceUsd,
    },
    `https://store.steampowered.com/api/appdetails?appids=${result.appid}&cc=${normCc}`
  );

  return result;
}

export async function fetchSteamDeals({
  category = "specials",
  minDiscount = 0,
  maxPriceUsd = null,
  cc = "US",
  limit = 15,
  fetcher = fetch,
} = {}) {
  const normCc = normalizeCountryCode(cc);
  const cleanCat = String(category || "specials").trim().toLowerCase();
  const minDisc = Number(minDiscount || 0);
  const maxPrice = maxPriceUsd !== null && maxPriceUsd !== "" ? Number(maxPriceUsd) : null;
  const safeLimit = Math.max(1, Math.min(30, Number(limit || 15)));

  const { data, cacheHit } = await getFeaturedCategoriesCached(normCc, fetcher);
  const bucketKeys =
    cleanCat === "all" ? ["specials", "top_sellers", "new_releases"] : [cleanCat];

  const seen = new Set();
  let items = [];
  for (const key of bucketKeys) {
    const raw = data?.[key]?.items || [];
    for (const it of raw) {
      if (!it?.id || seen.has(it.id)) continue;
      seen.add(it.id);
      const initialPrice = centsToAmount(it.original_price ?? 0);
      const finalPrice = centsToAmount(it.final_price ?? 0);
      const discountPercent =
        typeof it.discount_percent === "number"
          ? it.discount_percent
          : computeDiscountPct(it.original_price, it.final_price);
      items.push({
        appid: Number(it.id),
        name: it.name,
        categoryBucket: key,
        storeUrl: `https://store.steampowered.com/app/${it.id}`,
        currency: it.currency || (normCc === "US" ? "USD" : normCc),
        originalPrice: initialPrice,
        finalPrice,
        discountPercent,
        savingsAmount:
          initialPrice !== null && finalPrice !== null
            ? Number(Math.max(0, initialPrice - finalPrice).toFixed(2))
            : 0,
        platforms: {
          windows: Boolean(it.windows_available),
          mac: Boolean(it.mac_available),
          linux: Boolean(it.linux_available),
        },
        headerImage: it.header_image || it.small_capsule_image || null,
      });
    }
  }

  items = items.filter((it) => {
    if (it.discountPercent < minDisc) return false;
    if (maxPrice !== null && it.finalPrice !== null && it.finalPrice > maxPrice) return false;
    return true;
  });

  if (cleanCat === "specials" || minDisc > 0) {
    items.sort((a, b) => b.discountPercent - a.discountPercent || (a.finalPrice ?? 999) - (b.finalPrice ?? 999));
  }

  const sliced = items.slice(0, safeLimit);
  return {
    service: "steampulse-x402",
    endpoint: "/api/steam/deals",
    category: cleanCat,
    country: normCc,
    filters: { minDiscount: minDisc, maxPriceUsd: maxPrice },
    totalMatched: items.length,
    returned: sliced.length,
    cacheHit,
    deals: sliced,
    auditReceipt: sha256Receipt(
      { category: cleanCat, country: normCc, appids: sliced.map((d) => d.appid) },
      `https://store.steampowered.com/api/featuredcategories/?cc=${normCc}&l=english`
    ),
  };
}

export function getSampleSearch() {
  const results = [
    {
      appid: 2379780,
      name: "Balatro",
      storeUrl: "https://store.steampowered.com/app/2379780",
      currency: "USD",
      initialPrice: 14.99,
      finalPrice: 14.99,
      discountPercent: 0,
      isFree: false,
      metascore: 90,
      platforms: { windows: true, mac: true, linux: false },
      genres: ["Casual", "Indie", "Strategy"],
      developers: ["LocalThunk"],
      releaseDate: "Feb 20, 2024",
      recommendationsTotal: 158420,
      liveCcu: 5690,
    },
    {
      appid: 367520,
      name: "Hollow Knight",
      storeUrl: "https://store.steampowered.com/app/367520",
      currency: "USD",
      initialPrice: 14.99,
      finalPrice: 7.49,
      discountPercent: 50,
      isFree: false,
      metascore: 87,
      platforms: { windows: true, mac: true, linux: true },
      genres: ["Action", "Adventure", "Indie"],
      developers: ["Team Cherry"],
      releaseDate: "Feb 24, 2017",
      recommendationsTotal: 512634,
      liveCcu: 9240,
    },
  ];
  return {
    service: "steampulse-x402",
    sample: true,
    query: "indie roguelike",
    country: "US",
    totalMatched: 2,
    returned: 2,
    results,
    auditReceipt: sha256Receipt({ sample: true, appids: [2379780, 367520] }, "deterministic-sample"),
  };
}

export function getSampleAppAudit() {
  const revenue = estimateBoxleiterRevenue({ recommendationsTotal: 512634, unitPriceUsd: 14.99 });
  return {
    found: true,
    sample: true,
    service: "steampulse-x402",
    appid: 367520,
    name: "Hollow Knight",
    storeUrl: "https://store.steampowered.com/app/367520",
    developers: ["Team Cherry"],
    publishers: ["Team Cherry"],
    pricing: { country: "US", currency: "USD", initial: 14.99, final: 7.49, discountPercent: 50, formatted: "$7.49" },
    regionalPricing: {
      US: { currency: "USD", initial: 14.99, final: 7.49, formatted: "$7.49", discountPercent: 50 },
      CN: { currency: "CNY", initial: 58, final: 29, formatted: "¥ 29.00", discountPercent: 50 },
      JP: { currency: "JPY", initial: 1700, final: 850, formatted: "¥ 850", discountPercent: 50 },
      DE: { currency: "EUR", initial: 14.79, final: 7.39, formatted: "7,39€", discountPercent: 50 },
    },
    metrics: { liveConcurrentPlayers: 9240, recommendationsTotal: 512634, metacriticScore: 87, dlcCount: 2 },
    genres: ["Action", "Adventure", "Indie"],
    indieRevenueEstimate: revenue,
    auditReceipt: sha256Receipt({ sample: true, appid: 367520 }, "deterministic-sample"),
  };
}

export function getSampleDeals() {
  return {
    service: "steampulse-x402",
    sample: true,
    category: "specials",
    country: "US",
    totalMatched: 2,
    returned: 2,
    deals: [
      {
        appid: 367520,
        name: "Hollow Knight",
        categoryBucket: "specials",
        storeUrl: "https://store.steampowered.com/app/367520",
        currency: "USD",
        originalPrice: 14.99,
        finalPrice: 7.49,
        discountPercent: 50,
        savingsAmount: 7.5,
      },
      {
        appid: 1145360,
        name: "Hades",
        categoryBucket: "specials",
        storeUrl: "https://store.steampowered.com/app/1145360",
        currency: "USD",
        originalPrice: 24.99,
        finalPrice: 9.99,
        discountPercent: 60,
        savingsAmount: 15.0,
      },
    ],
    auditReceipt: sha256Receipt({ sample: true, deals: [367520, 1145360] }, "deterministic-sample"),
  };
}
