import crypto from "node:crypto";
import { getAuthenticatedUser, jsonResponse } from "./_lib/session.mjs";
import { getEnvValue } from "./_lib/env.mjs";
import { callGeminiWithFallback } from "./ai-assist.mjs";

const IS_NETLIFY_PROD = Boolean(process.env.NETLIFY || process.env.SITE_ID);
const LISTING_TIMEOUT_MS = IS_NETLIFY_PROD ? 4800 : 6000;
const DETAIL_TIMEOUT_MS = IS_NETLIFY_PROD ? 3400 : 4500;
const MAX_DETAIL_LINKS_PER_SOURCE = Math.max(
  1,
  Math.min(12, Number(getEnvValue("REFRESH_MAX_DETAIL_LINKS", IS_NETLIFY_PROD ? "3" : "8")) || (IS_NETLIFY_PROD ? 3 : 8))
);
const MAX_RSS_ITEMS_PER_SOURCE = Math.max(
  1,
  Math.min(12, Number(getEnvValue("REFRESH_MAX_RSS_ITEMS", IS_NETLIFY_PROD ? "3" : "8")) || (IS_NETLIFY_PROD ? 3 : 8))
);
const UA_HEADER = "Mozilla/5.0 (compatible; CINEMAG-Sync/1.0; +https://cinemag.netlify.app)";

const OFFICIAL_SOURCES = [
  // 1. MUBİ Film Önerileri
  {
    id: "mubi",
    name: "MUBİ Notebook",
    domain: "mubi.com",
    url: "https://mubi.com/notebook/posts.rss",
    category: "MUBİ Film Önerileri",
    mode: "rss"
  },
  {
    id: "mubi-collections",
    name: "MUBİ Türkiye Koleksiyonları",
    domain: "mubi.com/tr/collections",
    url: "https://mubi.com/tr/collections",
    category: "MUBİ Film Önerileri",
    mode: "mubi_collections"
  },

  // 2. Uluslararası Festivaller
  {
    id: "indiewire",
    name: "IndieWire (Film)",
    domain: "indiewire.com",
    url: "https://www.indiewire.com/c/film/feed/",
    category: "Uluslararası Festivaller",
    mode: "rss"
  },
  {
    id: "berlinale",
    name: "Berlinale",
    domain: "berlinale.de",
    url: "https://www.berlinale.de/en/news-topics/news/all-news.html",
    category: "Uluslararası Festivaller",
    mode: "listing",
    detailPattern: /\/en\/\d{4}\/news-press-releases\/\d+\.html/i
  },
  {
    id: "venice",
    name: "La Biennale di Venezia",
    domain: "labiennale.org",
    url: "https://www.labiennale.org/it/news",
    category: "Uluslararası Festivaller",
    mode: "listing",
    detailPattern: /\/it\/news\/[a-z0-9%-]{8,}/i
  },
  {
    id: "oscars",
    name: "Akademi Ödülleri (Oscars)",
    domain: "oscars.org",
    url: "https://www.oscars.org/news",
    category: "Uluslararası Festivaller",
    mode: "listing",
    detailPattern: /press\.oscars\.org\/news\/[a-z0-9-]{8,}/i
  },
  {
    id: "sundance",
    name: "Sundance Film Festivali",
    domain: "festival.sundance.org",
    url: "https://festival.sundance.org/highlights/",
    fallbackRssUrl: "https://www.sundance.org/feed/",
    category: "Uluslararası Festivaller",
    mode: "listing",
    detailPattern: /sundance\.org\/(blogs|highlights)\/[a-z0-9-]{10,}/i
  },
  {
    id: "variety",
    name: "Variety (Film)",
    domain: "variety.com",
    url: "https://variety.com/v/film/feed/",
    category: "Uluslararası Festivaller",
    mode: "rss"
  },
  {
    id: "sansebastian",
    name: "San Sebastián Festivali",
    domain: "sansebastianfestival.com",
    url: "https://www.sansebastianfestival.com/berriak/2/eu",
    category: "Uluslararası Festivaller",
    mode: "listing",
    detailPattern: /\/\d{4}\/berriak\/1\/\d+\/eu/i
  },
  {
    id: "deadline",
    name: "Deadline (Film)",
    domain: "deadline.com",
    url: "https://deadline.com/v/film/feed/",
    category: "Uluslararası Festivaller",
    mode: "rss"
  },
  {
    id: "hollywoodreporter",
    name: "The Hollywood Reporter (Film)",
    domain: "hollywoodreporter.com",
    url: "https://www.hollywoodreporter.com/c/movies/feed/",
    category: "Uluslararası Festivaller",
    mode: "rss"
  },
  {
    id: "torino",
    name: "Torino Film Festivali",
    domain: "torinofilmfest.org",
    url: "https://www.torinofilmfest.org/feed/",
    category: "Uluslararası Festivaller",
    mode: "rss"
  },
  {
    id: "montreal",
    name: "Montreal Film Festivali",
    domain: "montrealinternationalfilmfestival.com",
    url: "https://www.montrealinternationalfilmfestival.com/",
    category: "Uluslararası Festivaller",
    mode: "listing"
  },
  {
    id: "filmstage",
    name: "The Film Stage",
    domain: "thefilmstage.com",
    url: "https://thefilmstage.com/feed/",
    category: "Uluslararası Festivaller",
    mode: "rss"
  },

  // 3. Türkiye'deki Festivaller
  {
    id: "iksv",
    name: "İstanbul Film Festivali (İKSV)",
    domain: "film.iksv.org",
    url: "https://film.iksv.org/tr/koprude-bulusmalar/haberler",
    category: "Türkiye'deki Festivaller",
    mode: "listing",
    detailPattern: /film\.iksv\.org\/tr\/haberler\/[a-z0-9-]{6,}/i
  },
  {
    id: "antalya",
    name: "Antalya Altın Portakal",
    domain: "antalyaff.com",
    url: "https://antalyaff.com/tr/blog",
    category: "Türkiye'deki Festivaller",
    mode: "listing",
    detailPattern: /\/tr\/blog_detay\/[^"'\s]+/i
  },
  {
    id: "ankara",
    name: "Ankara Film Festivali",
    domain: "filmfestankara.org.tr",
    url: "https://filmfestankara.org.tr/haberler",
    category: "Türkiye'deki Festivaller",
    mode: "listing",
    detailPattern: /filmfestankara\.org\.tr\/[a-z0-9-]{16,}$/i,
    fromHeadingsOnly: true
  },
  {
    id: "adana",
    name: "Adana Altın Koza",
    domain: "altinkozaff.org.tr",
    url: "https://altinkozaff.org.tr/feed/",
    category: "Türkiye'deki Festivaller",
    mode: "rss"
  },

  // 4. Film Destek Fonları (& Sinema Dergileri / Programları)
  {
    id: "trt12punto",
    name: "TRT 12 Punto",
    domain: "trt12punto.com",
    url: "https://trt12punto.com/haberler/",
    fallbackRssUrl: "https://trt12punto.com/feed/",
    category: "Film Destek Fonları",
    mode: "listing",
    detailPattern: /trt12punto\.com\/[a-z0-9-]{15,}\/?$/i
  },
  {
    id: "iksv-kopru",
    name: "Köprüde Buluşmalar (İKSV)",
    domain: "film.iksv.org/koprude-bulusmalar",
    url: "https://film.iksv.org/tr/koprude-bulusmalar",
    category: "Film Destek Fonları",
    mode: "listing"
  },
  {
    id: "wcf",
    name: "World Cinema Fund (Berlinale)",
    domain: "berlinale.de/wcf",
    url: "https://www.berlinale.de/en/wcf/home/news/news-wcf.html",
    category: "Film Destek Fonları",
    mode: "listing",
    detailPattern: /\/en\/\d{4}\/news-press-releases\/news-wcf-detail_\d+\.html/i
  },
  {
    id: "biennale-college",
    name: "Biennale College Cinema",
    domain: "labiennale.org/en/news",
    url: "https://www.labiennale.org/en/news",
    category: "Film Destek Fonları",
    mode: "listing",
    detailPattern: /\/en\/news\/[a-z0-9%-]{8,}/i
  },
  {
    id: "sundance-funds",
    name: "Sundance Institute Fonları",
    domain: "sundance.org/blogs",
    url: "https://www.sundance.org/blogs/",
    category: "Film Destek Fonları",
    mode: "listing",
    detailPattern: /www\.sundance\.org\/blogs\/[a-z0-9-]{12,}\/?$/i
  },
  {
    id: "cahiers",
    name: "Cahiers du Cinéma",
    domain: "cahiersducinema.com",
    url: "https://cahiersducinema.com/fr-fr/actualites",
    category: "Film Destek Fonları",
    mode: "listing",
    detailPattern: /\/fr-fr\/article\/actualites\/[a-z0-9-]+/i
  },
  {
    id: "altyazi",
    name: "Altyazı Sinema Dergisi",
    domain: "altyazi.net",
    url: "https://altyazi.net/feed/",
    fallbackRssUrls: [
      "https://fasikul.altyazi.net/feed/",
      "https://altyazi.net/yazilar/feed/"
    ],
    category: "Film Destek Fonları",
    mode: "rss"
  },
  {
    id: "beyazperde",
    name: "Beyazperde",
    domain: "beyazperde.com",
    url: "https://www.beyazperde.com/rss/haberler.xml",
    category: "Film Destek Fonları",
    mode: "rss"
  },
  {
    id: "oscars-nicholl",
    name: "Academy Nicholl Fellowships",
    domain: "oscars.org/nicholl",
    url: "https://www.oscars.org/nicholl",
    category: "Film Destek Fonları",
    mode: "listing"
  },

  // 5. Anime Sineması
  {
    id: "ann-anime",
    name: "Anime News Network",
    domain: "animenewsnetwork.com",
    url: "https://www.animenewsnetwork.com/all/rss.xml?ann-edition=us",
    category: "Anime Sineması",
    mode: "rss"
  },
  {
    id: "rt-anime",
    name: "Rotten Tomatoes Anime",
    domain: "editorial.rottentomatoes.com/anime",
    url: "https://editorial.rottentomatoes.com/guide/best-anime-movies/",
    category: "Anime Sineması",
    mode: "listing"
  },

  // 6. Rotten Tomatoes Haberleri
  {
    id: "rottentomatoes",
    name: "Rotten Tomatoes",
    domain: "editorial.rottentomatoes.com",
    url: "https://editorial.rottentomatoes.com/weekend-box-office/",
    fallbackRssUrl: "https://editorial.rottentomatoes.com/feed/",
    category: "Rotten Tomatoes Haberleri",
    mode: "listing",
    detailPattern: /editorial\.rottentomatoes\.com\/article\/[a-z0-9-]{14,}\/?$/i
  },

  // 7. Film Hafızası Haberleri
  {
    id: "filmhafizasi",
    name: "Film Hafızası",
    domain: "filmhafizasi.com",
    url: "https://filmhafizasi.com/feed/",
    fallbackRssUrl: "https://filmhafizasi.com/category/haberler/feed/",
    category: "Film Hafızası Haberleri",
    mode: "rss"
  }
];

function decodeBasicEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function decodeXmlEntities(str) {
  return decodeBasicEntities(str)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtmlPreservingParagraphs(str) {
  const unescaped = decodeBasicEntities(str)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<figure[\s\S]*?<\/figure>/gi, "\n\n")
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const paragraphs = unescaped
    .split(/\n{2,}/)
    .map(p => p.replace(/[ \t\r\n]+/g, " ").trim())
    .filter(p => p.length >= 25 && !/^(cookie|çerez|abone ol|subscribe|all rights reserved|tüm hakları)/i.test(p));

  return paragraphs.join("\n\n").slice(0, 15000).trim();
}

function makeShortSummary(fullText, fallback = "") {
  const flat = String(fullText || fallback || "").replace(/\s+/g, " ").trim();
  if (flat.length <= 320) return flat;
  const cut = flat.slice(0, 320);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 200 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

function truncateAtParagraphBoundary(text, maxChars) {
  const clean = String(text || "").trim();
  if (clean.length <= maxChars) return clean;

  const paragraphs = clean.split(/\n{2,}/);
  const selected = [];
  let total = 0;
  for (const p of paragraphs) {
    const nextLen = total + (selected.length ? 2 : 0) + p.length;
    if (nextLen > maxChars) break;
    selected.push(p);
    total = nextLen;
  }
  if (selected.length > 0) {
    return selected.join("\n\n").trim();
  }

  const slice = clean.slice(0, maxChars);
  const lastDot = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  if (lastDot > maxChars * 0.6) {
    return slice.slice(0, lastDot + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > maxChars * 0.6 ? slice.slice(0, lastSpace) : slice).trim();
}

async function fetchTextWithTimeout(url, timeoutMs, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": UA_HEADER,
        Accept: "application/rss+xml, application/xml, text/xml, text/html;q=0.9",
        ...extraHeaders
      },
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!resp.ok || resp.status === 202) {
      const errorMsg =
        resp.status === 403 || resp.status === 202
          ? `HTTP ${resp.status} (Site bot/WAF korumalı)`
          : `HTTP ${resp.status} yanıtı alındı`;
      return { ok: false, status: resp.status, error: errorMsg };
    }
    const contentType = (resp.headers.get("content-type") || "").toLowerCase();
    const text = await resp.text();
    return { ok: true, status: resp.status, contentType, text, finalUrl: resp.url || url };
  } catch (err) {
    clearTimeout(timer);
    const reason =
      err?.name === "AbortError"
        ? `Zaman aşımı (${(timeoutMs / 1000).toFixed(1)} sn içinde yanıt alınamadı)`
        : "Ağ bağlantısı kurulamadı veya erişim kısıtlandı";
    return { ok: false, status: 0, error: reason };
  }
}

function normalizeUrl(raw, baseUrl) {
  const val = decodeBasicEntities(String(raw || "")).trim();
  if (!val || val.startsWith("#") || /^(javascript|mailto|tel|data):/i.test(val)) return "";
  try {
    const resolved = new URL(val, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return "";
    return resolved.href;
  } catch {
    return "";
  }
}

function isLikelyContentImage(url) {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (lower.startsWith("data:")) return false;
  if (/\.(svg|ico)(\?|$)/i.test(lower)) return false;
  if (/(1x1|pixel|spacer|gravatar|emoji|logo|icon|avatar|badge|spinner|placeholder|doubleclick|\/ads\/|facebook\.com\/tr)/i.test(lower)) {
    return false;
  }
  return true;
}

function getScopedArticleHtml(html) {
  const cleaned = String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
    .replace(/<form[\s\S]*?<\/form>/gi, " ");

  return (
    (cleaned.match(/<article[\s\S]*?<\/article>/i) || [])[0] ||
    (cleaned.match(/<main[\s\S]*?<\/main>/i) || [])[0] ||
    cleaned
  );
}

function extractImagesFromHtml(html, baseUrl, metaImage = "") {
  const seen = new Set();
  const images = [];

  const pushImg = rawUrl => {
    const abs = normalizeUrl(rawUrl, baseUrl);
    if (!abs || !isLikelyContentImage(abs) || seen.has(abs)) return;
    seen.add(abs);
    images.push(abs);
  };

  if (metaImage) pushImg(metaImage);

  const scope = getScopedArticleHtml(html);
  const imgTags = scope.match(/<img\b[^>]*>/gi) || [];
  for (const tag of imgTags) {
    if (images.length >= 8) break;
    const srcMatch =
      tag.match(/\b(?:data-src|data-lazy-src|src)=["']([^"']+)["']/i) ||
      tag.match(/\b(?:data-srcset|srcset)=["']([^"']+)["']/i);
    if (!srcMatch?.[1]) continue;
    const candidate = srcMatch[1].split(",")[0].trim().split(/\s+/)[0];
    pushImg(candidate);
  }

  return images.slice(0, 8);
}

function normalizeVideoEmbed(rawUrl, baseUrl = "") {
  const abs = baseUrl ? normalizeUrl(rawUrl, baseUrl) : normalizeUrl(rawUrl, "https://cinemag.app");
  if (!abs) return null;
  try {
    const u = new URL(abs);
    const host = u.hostname.toLowerCase();

    if (host.includes("youtube.com") || host === "youtu.be" || host.includes("youtube-nocookie.com")) {
      let id = "";
      if (host === "youtu.be") {
        id = u.pathname.replace(/^\//, "").split("/")[0];
      } else if (u.pathname.startsWith("/embed/")) {
        id = u.pathname.split("/embed/")[1]?.split("/")[0] || "";
      } else if (u.pathname.startsWith("/shorts/")) {
        id = u.pathname.split("/shorts/")[1]?.split("/")[0] || "";
      } else {
        id = u.searchParams.get("v") || "";
      }
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return {
          type: "iframe",
          embedUrl: `https://www.youtube.com/embed/${id}`,
          url: abs
        };
      }
    }

    if (host.includes("vimeo.com")) {
      const m = u.pathname.match(/\/(?:video\/)?(\d{5,15})/);
      if (m?.[1]) {
        return {
          type: "iframe",
          embedUrl: `https://player.vimeo.com/video/${m[1]}`,
          url: abs
        };
      }
    }

    if (/\.(mp4|webm|m3u8)(\?|$)/i.test(abs)) {
      return {
        type: "video",
        url: abs
      };
    }
  } catch {
    return null;
  }
  return null;
}

function extractVideosFromHtml(html, baseUrl) {
  const seen = new Set();
  const videos = [];

  const pushVideo = rawUrl => {
    if (videos.length >= 4) return;
    const parsed = normalizeVideoEmbed(rawUrl, baseUrl);
    if (!parsed) return;
    const key = parsed.embedUrl || parsed.url;
    if (seen.has(key)) return;
    seen.add(key);
    videos.push(parsed);
  };

  const ogVideo = extractMetaContent(html, "property", "og:video");
  const ogVideoSecure = extractMetaContent(html, "property", "og:video:secure_url");
  if (ogVideoSecure) pushVideo(ogVideoSecure);
  if (ogVideo) pushVideo(ogVideo);

  const scope = getScopedArticleHtml(html);
  for (const m of scope.matchAll(/<(?:iframe|video|source)\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)) {
    pushVideo(m[1]);
  }
  for (const m of scope.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>/gi)) {
    if (/(youtube\.com|youtu\.be|vimeo\.com|\.(mp4|webm|m3u8)(\?|$))/i.test(m[1])) {
      pushVideo(m[1]);
    }
  }

  return videos.slice(0, 4);
}

function extractInlineLinksFromHtml(html, baseUrl) {
  const seen = new Set();
  const links = [];
  const normalizedBase = normalizeUrl(baseUrl, baseUrl).replace(/\/$/, "");
  const scope = getScopedArticleHtml(html);

  for (const m of scope.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    if (links.length >= 12) break;
    const abs = normalizeUrl(m[1], baseUrl);
    if (!abs) continue;
    const cleanAbs = abs.replace(/\/$/, "");
    if (cleanAbs === normalizedBase) continue;
    if (/\.(jpg|jpeg|png|webp|gif|svg|ico|css|js|mp4|webm)(\?|$)/i.test(abs)) continue;
    if (/(facebook\.com\/sharer|twitter\.com\/intent|x\.com\/intent|wa\.me|api\.whatsapp\.com|linkedin\.com\/share|pinterest\.com\/pin)/i.test(abs)) {
      continue;
    }

    const label = decodeXmlEntities(m[2]).slice(0, 110).trim();
    if (label.length < 4) continue;
    if (/^(read more|devamı|devamını oku|more|share|paylaş|cookie|çerez|privacy|gizlilik|skip to content|ana sayfa|home|login|giriş|kayıt)$/i.test(label)) {
      continue;
    }

    if (seen.has(abs)) continue;
    seen.add(abs);
    links.push({ text: label, url: abs });
  }

  return links;
}

function normalizeCanonicalUrl(rawUrl) {
  if (!rawUrl) return "";
  try {
    const parsed = new URL(String(rawUrl).trim());
    parsed.hash = "";
    for (const k of [...parsed.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref|cmp|source)/i.test(k)) {
        parsed.searchParams.delete(k);
      }
    }
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    const pathname = parsed.pathname.replace(/\/+$/, "");
    const qs = parsed.searchParams.toString();
    return `${host}${pathname}${qs ? `?${qs}` : ""}`;
  } catch {
    return String(rawUrl || "").trim().toLowerCase().replace(/\/+$/, "");
  }
}

function mergeUniqueImages(a = [], b = []) {
  return Array.from(new Set([...(a || []), ...(b || [])].filter(Boolean))).slice(0, 8);
}

function mergeUniqueVideos(a = [], b = []) {
  const map = new Map();
  for (const v of [...(a || []), ...(b || [])]) {
    if (!v) continue;
    const key = v.embedUrl || v.url;
    if (key && !map.has(key)) map.set(key, v);
  }
  return Array.from(map.values()).slice(0, 4);
}

function mergeUniqueLinks(a = [], b = []) {
  const map = new Map();
  for (const l of [...(a || []), ...(b || [])]) {
    if (l?.url && !map.has(l.url)) map.set(l.url, l);
  }
  return Array.from(map.values()).slice(0, 12);
}

function parseRssItems(xmlText, source) {
  const items = [];
  const itemMatches = xmlText.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const raw of itemMatches.slice(0, MAX_RSS_ITEMS_PER_SOURCE)) {
    const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const linkMatch = raw.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const encodedMatch = raw.match(/<content:encoded[^>]*>([\s\S]*?)<\/content:encoded>/i);
    const descMatch = raw.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const dateMatch = raw.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);

    const title = decodeXmlEntities(titleMatch?.[1] || "");
    const link = decodeXmlEntities(linkMatch?.[1] || "");
    const rawBodyHtml = decodeBasicEntities(
      `${encodedMatch?.[1] || ""}\n${descMatch?.[1] || ""}`
    );

    const encodedFull = decodeHtmlPreservingParagraphs(encodedMatch?.[1] || "");
    const descFull = decodeHtmlPreservingParagraphs(descMatch?.[1] || "");
    const fullContent =
      encodedFull.length >= descFull.length
        ? encodedFull
        : descFull || decodeXmlEntities(descMatch?.[1] || "");
    const fallback = `${source.name} resmî akışından alınan güncel kayıt.`;
    const summary = makeShortSummary(fullContent, fallback);

    const parsedDate = dateMatch?.[1] ? new Date(dateMatch[1]) : null;
    const pubDate =
      parsedDate && !isNaN(parsedDate.getTime())
        ? parsedDate.toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

    if (title && link && link.startsWith("http")) {
      const rssMediaUrls = [];
      for (const m of raw.matchAll(/<(?:media:content|media:thumbnail)\b[^>]*\burl=["']([^"']+)["'][^>]*>/gi)) {
        rssMediaUrls.push(m[1]);
      }
      for (const m of raw.matchAll(/<enclosure\b[^>]*\burl=["']([^"']+)["'][^>]*\btype=["']image\/[^"']+["'][^>]*>/gi)) {
        rssMediaUrls.push(m[1]);
      }

      const inlineImages = extractImagesFromHtml(rawBodyHtml, link);
      const images = mergeUniqueImages(
        rssMediaUrls.map(u => normalizeUrl(u, link)).filter(isLikelyContentImage),
        inlineImages
      );
      const videos = extractVideosFromHtml(rawBodyHtml, link);
      const links = extractInlineLinksFromHtml(rawBodyHtml, link);

      const slug = crypto
        .createHash("sha256")
        .update(normalizeCanonicalUrl(link) || link)
        .digest("hex")
        .slice(0, 12);
      items.push({
        id: `news-${source.id}-${slug}`,
        type: "news",
        category: source.category,
        subCategory: source.name,
        title,
        originalTitle: title,
        summary: summary || fallback,
        content: fullContent || summary || fallback,
        imageUrl: images[0] || "",
        images,
        videos,
        links,
        source: source.name,
        sourceUrl: link,
        publishDate: pubDate
      });
    }
  }
  return items;
}

async function enrichRssItems(items) {
  return Promise.all(
    items.map(async item => {
      const needsDetail = (item.content || "").length < 650 || !item.imageUrl;
      if (!needsDetail || !item.sourceUrl || !item.sourceUrl.startsWith("http")) {
        return item;
      }
      const dRes = await fetchTextWithTimeout(item.sourceUrl, DETAIL_TIMEOUT_MS);
      if (!dRes.ok) return item;

      const detailUrl = dRes.finalUrl || item.sourceUrl;
      const fullBody = extractFullArticleContent(dRes.text);
      const ogImage =
        extractMetaContent(dRes.text, "property", "og:image") ||
        extractMetaContent(dRes.text, "name", "twitter:image");
      const detailImages = extractImagesFromHtml(dRes.text, detailUrl, ogImage);
      const detailVideos = extractVideosFromHtml(dRes.text, detailUrl);
      const detailLinks = extractInlineLinksFromHtml(dRes.text, detailUrl);

      const mergedImages = mergeUniqueImages(item.images, detailImages);
      const mergedVideos = mergeUniqueVideos(item.videos, detailVideos);
      const mergedLinks = mergeUniqueLinks(item.links, detailLinks);
      const bestContent =
        fullBody.length > (item.content || "").length ? fullBody : item.content;

      return {
        ...item,
        content: bestContent,
        summary: makeShortSummary(bestContent, item.summary),
        imageUrl: item.imageUrl || mergedImages[0] || "",
        images: mergedImages,
        videos: mergedVideos,
        links: mergedLinks
      };
    })
  );
}

function extractMetaContent(html, attrName, attrValue) {
  const re1 = new RegExp(
    `<meta[^>]*${attrName}=["']${attrValue}["'][^>]*content=["']([^"']+)["'][^>]*>`,
    "i"
  );
  const re2 = new RegExp(
    `<meta[^>]*content=["']([^"']+)["'][^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    "i"
  );
  const match = html.match(re1) || html.match(re2);
  return decodeXmlEntities(match?.[1] || "");
}

function extractPublishDate(html) {
  const candidates = [
    extractMetaContent(html, "property", "article:published_time"),
    extractMetaContent(html, "name", "publish-date"),
    extractMetaContent(html, "name", "date"),
    (html.match(/<time[^>]+datetime=["']([^"']+)["']/i) || [])[1] || "",
    (html.match(/"datePublished"\s*:\s*"([^"]+)"/i) || [])[1] || ""
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function extractFullArticleContent(html) {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
    .replace(/<form[\s\S]*?<\/form>/gi, " ");

  const scope =
    (cleaned.match(/<article[\s\S]*?<\/article>/i) || [])[0] ||
    (cleaned.match(/<main[\s\S]*?<\/main>/i) || [])[0] ||
    cleaned;

  const rawBlocks = [...scope.matchAll(/<(p|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map(m => decodeXmlEntities(m[2]))
    .filter(
      p =>
        p.length >= 30 &&
        !/cookie|çerez|abone ol|subscribe|all rights reserved|tüm hakları|privacy policy|gizlilik politikası/i.test(p)
    );

  const paragraphs = [];
  for (const p of rawBlocks) {
    if (paragraphs[paragraphs.length - 1] !== p) {
      paragraphs.push(p);
    }
  }

  return paragraphs.join("\n\n").slice(0, 15000).trim();
}

function parseDetailPage(htmlText, detailUrl, source) {
  const ogTitle = extractMetaContent(htmlText, "property", "og:title");
  const h1Tag = decodeXmlEntities((htmlText.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "");
  const titleTag = decodeXmlEntities((htmlText.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
  const ogDesc = extractMetaContent(htmlText, "property", "og:description");
  const metaDesc = extractMetaContent(htmlText, "name", "description");
  const ogImage =
    extractMetaContent(htmlText, "property", "og:image") ||
    extractMetaContent(htmlText, "name", "twitter:image");
  const fullBody = extractFullArticleContent(htmlText);

  const isGenericH1 = !h1Tag || h1Tag.length < 10 || /donostia zinemaldia|san sebastian/i.test(h1Tag);
  const rawTitle = (!isGenericH1 && h1Tag.length <= 180 ? h1Tag : ogTitle || titleTag).trim();
  const title = rawTitle.slice(0, 180);
  const fallback = `${source.name} resmî haber detay sayfasından alınan güncel içerik.`;
  const content = fullBody.length >= 60 ? fullBody : (ogDesc || metaDesc || fallback).trim();
  const summary = makeShortSummary(content, ogDesc || metaDesc || fallback);

  if (!title || title.length < 5) return null;

  const images = extractImagesFromHtml(htmlText, detailUrl, ogImage);
  const videos = extractVideosFromHtml(htmlText, detailUrl);
  const links = extractInlineLinksFromHtml(htmlText, detailUrl);

  const slug = crypto
    .createHash("sha256")
    .update(normalizeCanonicalUrl(detailUrl) || detailUrl)
    .digest("hex")
    .slice(0, 12);
  return {
    id: `news-${source.id}-${slug}`,
    type: "news",
    category: source.category,
    subCategory: source.name,
    title,
    originalTitle: title,
    summary,
    content,
    imageUrl: images[0] || "",
    images,
    videos,
    links,
    source: source.name,
    sourceUrl: detailUrl,
    publishDate: extractPublishDate(htmlText)
  };
}

function extractDetailLinks(htmlText, baseUrl, source) {
  if (!source.detailPattern) return [];
  const base = new URL(baseUrl);
  const seen = new Set();
  const links = [];

  const searchHtml = source.fromHeadingsOnly
    ? ([...htmlText.matchAll(/<h[234][^>]*>[\s\S]*?<\/h[234]>/gi)].map(m => m[0]).join("\n") || htmlText)
    : htmlText;

  const matches = searchHtml.matchAll(/href=["']([^"'#]+)["']/gi);
  for (const m of matches) {
    let absUrl;
    try {
      absUrl = new URL(m[1], base).href;
    } catch {
      continue;
    }
    if (absUrl === base.href || absUrl.includes("%7B") || /\.(pdf|jpg|jpeg|png|webp|svg|zip)$/i.test(absUrl)) {
      continue;
    }
    if (source.detailPattern.test(absUrl) && !seen.has(absUrl)) {
      seen.add(absUrl);
      links.push(absUrl);
      if (links.length >= MAX_DETAIL_LINKS_PER_SOURCE) break;
    }
  }
  return links;
}

function isKnownUrl(rawUrl, knownUrlSet) {
  if (!rawUrl || !knownUrlSet || knownUrlSet.size === 0) return false;
  const key = normalizeCanonicalUrl(rawUrl);
  return Boolean(key && knownUrlSet.has(key));
}

async function tryFallbackRssFeeds(source, knownUrlSet = new Set()) {
  const urls = Array.isArray(source.fallbackRssUrls)
    ? source.fallbackRssUrls
    : source.fallbackRssUrl
      ? [source.fallbackRssUrl]
      : [];

  for (const rssUrl of urls) {
    if (!rssUrl) continue;
    const rssRes = await fetchTextWithTimeout(rssUrl, LISTING_TIMEOUT_MS);
    if (rssRes.ok && (rssRes.contentType.includes("xml") || rssRes.text.includes("<item>"))) {
      const parsed = parseRssItems(rssRes.text, source);
      if (parsed.length === 0) continue;
      const newRss = parsed.filter(it => !isKnownUrl(it.sourceUrl, knownUrlSet));
      const skippedCount = parsed.length - newRss.length;
      const rssItems = newRss.length > 0 ? await enrichRssItems(newRss) : [];
      return {
        sourceStatus: { id: source.id, domain: source.domain, status: "ok", fetchedCount: rssItems.length, skippedCount },
        items: rssItems
      };
    }
  }
  return null;
}

function extractNextDataJson(html) {
  const match = String(html || "").match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

const MUBI_TR_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.6,en;q=0.5"
};

const MUBI_CATEGORY_MAP = {
  "Öne Çıkanlar": {
    key: "one-cikanlar",
    url: "https://mubi.com/tr/films?sort=trending",
    desc: "MUBİ Türkiye'de öne çıkan ve gündemdeki filmler."
  },
  "MUBİ'de Yeni": {
    key: "mubide-yeni",
    url: "https://mubi.com/tr/films?sort=year",
    desc: "MUBİ Türkiye kataloğundaki en yeni yapımlar."
  },
  "MUBİ Sunumları": {
    key: "mubi-sunumlari",
    url: "https://mubi.com/tr/collections/mubi-releases",
    desc: "MUBİ Sunumları özel gösterim seçkisi."
  },
  Koleksiyon: {
    key: "koleksiyon",
    url: "https://mubi.com/tr/collections/filmmaking",
    desc: "MUBİ Türkiye küratör koleksiyon seçkisi."
  },
  "Popüler": {
    key: "populer",
    url: "https://mubi.com/tr/films?sort=popularity_quality_score",
    desc: "MUBİ Türkiye'de en popüler filmler."
  },
  "Küratörün Sahnesi": {
    key: "kuratorun-sahnesi",
    url: "https://mubi.com/tr/collections/modern-provocations",
    desc: "MUBİ küratörlerinin öne çıkardığı çağdaş seçki."
  },
  "Bir Bölüm Daha: Diziler": {
    key: "diziler",
    url: "https://mubi.com/tr/films?genre=TV+Movie&sort=weighted_rating",
    fallbackUrl: "https://mubi.com/tr/films?genre=Drama&sort=trending",
    desc: "MUBİ Türkiye dizi, mini dizi ve televizyon yapımları seçkisi."
  },
  "Biz Bize": {
    key: "biz-bize",
    url: "https://mubi.com/tr/collections/chosen-families",
    desc: "Seçilmiş aileler ve samimi hikâyeler seçkisi."
  },
  "MUBİ Top 1000": {
    key: "top-1000",
    url: "https://mubi.com/tr/films?sort=weighted_rating",
    desc: "MUBİ izleyicilerinin en yüksek puan verdiği başyapıtlar."
  },
  "En Yeni En İyi": {
    key: "en-yeni-en-iyi",
    url: "https://mubi.com/tr/films?year=2020&sort=weighted_rating",
    sliceStart: 4,
    desc: "2020 sonrası dönemin en yüksek puanlı filmleri."
  },
  "Başucu Filmleri": {
    key: "basucu-filmleri",
    url: "https://mubi.com/tr/films?year=2000&sort=weighted_rating",
    desc: "2000'ler sinemasının başucu klasikleri."
  },
  "Seyircinin Seçimi": {
    key: "seyircinin-secimi",
    url: "https://mubi.com/tr/films?sort=wanted_sort",
    desc: "MUBİ seyircilerinin en çok izlemek istediği filmler."
  },
  "Eski Dostlar": {
    key: "eski-dostlar",
    url: "https://mubi.com/tr/films?year=1990&sort=weighted_rating",
    desc: "1990'lar sinemasının unutulmaz klasikleri."
  },
  "Sinemanın Sıfırıncı Yılı: İlk Başyapıtlar": {
    key: "ilk-basyapitlar",
    url: "https://mubi.com/tr/collections/early-cinema",
    desc: "Sinema tarihinin ilk dönem başyapıtları."
  },
  "Dostlar, Sevgililer, Yabancılar": {
    key: "dostlar-sevgililer",
    url: "https://mubi.com/tr/collections/friends-lovers-strangers-tr",
    desc: "İlişkiler, dostluklar ve karşılaşmalar üzerine MUBİ seçkisi."
  },
  "Bit Pazarı": {
    key: "bit-pazari",
    url: "https://mubi.com/tr/films?year=1970&sort=weighted_rating",
    desc: "1970'ler arşivinden kült ve nadide yapımlar."
  },
  "Radikal Şiirsellik: İran Sinemasının Hazineleri": {
    key: "iran-sinemasi",
    url: "https://mubi.com/tr/films?country=Iran&sort=weighted_rating",
    desc: "İran sinemasının şiirsel başyapıtları."
  },
  "Şimdi Cannes Zamanı": {
    key: "cannes-zamani",
    url: "https://mubi.com/tr/films?country=France&sort=weighted_rating",
    preferAwarded: true,
    desc: "Cannes ve Fransız sinemasının öne çıkan filmleri."
  },
  "Ve Oscar'ı Kazanan": {
    key: "ve-oscar",
    url: "https://mubi.com/tr/collections/oscars",
    desc: "Oscar ödüllü filmler MUBİ seçkisi."
  },
  "Film Festivallerinin Gözde Filmleri": {
    key: "festival-gozdeleri",
    url: "https://mubi.com/tr/films?year=2010&sort=weighted_rating",
    preferAwarded: true,
    sliceStart: 4,
    desc: "Uluslararası film festivallerinin gözde yapımları."
  },
  "MUBİ Podcast'ten Seçmeler": {
    key: "mubi-podcast",
    url: "https://mubi.com/tr/collections/sonic-journeys",
    desc: "Ses, müzik ve MUBİ küratör seçkileri."
  },
  "Yeni Bir Bakışla: Kameranın Ardındaki Kadınlar": {
    key: "kadin-yonetmenler",
    url: "https://mubi.com/tr/collections/women-directors",
    desc: "Kadın yönetmenlerin imzasını taşıyan MUBİ seçkisi."
  },
  "Altın Palmiyeler, Aslanlar, Ayılar: Festivallerden Büyük Ödülle Dönenler": {
    key: "buyuk-odulluler",
    url: "https://mubi.com/tr/films?sort=popularity_quality_score",
    preferAwarded: true,
    sliceStart: 6,
    desc: "Cannes, Venedik ve Berlin gibi büyük festivallerden ödülle dönen yapımlar."
  },
  "Aranıyor: Suç Filmleri": {
    key: "suc-filmleri",
    url: "https://mubi.com/tr/films?genre=Crime&sort=weighted_rating",
    desc: "Suç ve gerilim sinemasının seçkin örnekleri."
  },
  "Kırmızı Halı: Cannes'dan Ödülle Dönenler": {
    key: "kirmizi-hali-cannes",
    url: "https://mubi.com/tr/films?country=France&sort=popularity_quality_score",
    preferAwarded: true,
    desc: "Cannes kırmızı halısından ve uluslararası yarışmalardan öne çıkanlar."
  }
};

function mapMubiFilmRecord(f, categoryName, cfg, sourceName = "MUBİ Türkiye Koleksiyonları") {
  const filmUrl = f.web_url
    ? String(f.web_url).replace("https://mubi.com/films/", "https://mubi.com/tr/films/")
    : `https://mubi.com/tr/films/${f.slug || f.id}`;

  const director =
    (Array.isArray(f.directors) ? f.directors.map(d => d?.name).filter(Boolean).join(", ") : "") || "Bilinmiyor";
  const country = Array.isArray(f.historic_countries) ? f.historic_countries.filter(Boolean).join(", ") : "";
  const genres = Array.isArray(f.genres) ? f.genres.filter(Boolean).join(", ") : "";
  const duration = f.duration ? `${f.duration} dk` : "";
  const rating = typeof f.average_rating_out_of_ten === "number" ? f.average_rating_out_of_ten.toFixed(1) : "";
  const awards = [f.award?.title, f.highlighted_industry_event_entry?.award_name].filter(Boolean).join(" · ");
  const festivals = [f.highlighted_industry_event_entry?.event_name].filter(Boolean).join(" · ");
  const synopsis = String(f.default_editorial || f.short_synopsis || `${categoryName} seçkisinde yer alan film.`).trim();
  const summary = String(f.short_synopsis || synopsis).trim();
  const content = [f.short_synopsis, f.default_editorial]
    .map(s => String(s || "").trim())
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .join("\n\n");
  const pickHttpUrl = v => (typeof v === "string" && /^https?:\/\//i.test(v.trim()) ? v.trim() : "");
  const imageUrl =
    pickHttpUrl(f.still_url) ||
    pickHttpUrl(f.stills?.retina) ||
    pickHttpUrl(f.stills?.standard) ||
    pickHttpUrl(f.portrait_image) ||
    "";
  const images = Array.from(
    new Set([imageUrl, pickHttpUrl(f.stills?.retina), pickHttpUrl(f.portrait_image)].filter(Boolean))
  );
  const videos = f.trailer_url ? [{ type: "video", url: f.trailer_url }] : [];

  return {
    id: `mubi-${cfg.key}-${f.slug || f.id}`,
    type: "mubi",
    category: "MUBİ Film Önerileri",
    subCategory: categoryName,
    collectionSlug: cfg.key,
    title: String(f.title || f.original_title || "").trim(),
    originalTitle: String(f.original_title || f.title || "").trim(),
    year: f.year ? String(f.year) : "",
    duration,
    director,
    country,
    genres,
    rating,
    synopsis,
    summary,
    content: content || synopsis,
    awards,
    festivals,
    categoryConnection: cfg.desc || `${categoryName} — MUBİ Türkiye seçkisi.`,
    imageUrl,
    images,
    videos,
    links: [{ text: `${categoryName} (MUBİ Türkiye)`, url: cfg.url }],
    source: sourceName,
    sourceUrl: filmUrl,
    publishDate: new Date().toISOString().slice(0, 10)
  };
}

async function fetchSingleMubiCategory(categoryName, maxFilms = 8, deletedNoImageSet = null) {
  const cfg = MUBI_CATEGORY_MAP[categoryName];
  if (!cfg) {
    return { ok: false, category: categoryName, items: [], error: `Bilinmeyen MUBİ kategorisi: ${categoryName}` };
  }

  const enFallback = cfg.url.includes("https://mubi.com/tr/")
    ? cfg.url.replace("https://mubi.com/tr/", "https://mubi.com/en/")
    : null;
  const urlsToTry = Array.from(new Set([cfg.url, cfg.fallbackUrl, enFallback].filter(Boolean)));
  let rawFilms = [];
  let gotValidHttp200 = false;
  let lastError = "MUBİ kategori verisi alınamadı";

  for (const targetUrl of urlsToTry) {
    const res = await fetchTextWithTimeout(targetUrl, LISTING_TIMEOUT_MS, MUBI_TR_HEADERS);
    if (!res.ok) {
      lastError = res.error || lastError;
      continue;
    }
    const nextData = extractNextDataJson(res.text);
    const pp = nextData?.props?.pageProps || {};
    gotValidHttp200 = true;
    const list = pp.collection?.films || pp.initialResultsPage?.results || [];
    if (Array.isArray(list) && list.length > 0) {
      rawFilms = list.filter(f => f && (f.title || f.original_title));
      break;
    }
  }

  if (rawFilms.length === 0) {
    return {
      ok: gotValidHttp200,
      empty: gotValidHttp200,
      category: categoryName,
      items: [],
      error: gotValidHttp200 ? "Bu kategoride içerik bulunamadı" : lastError
    };
  }

  let ordered = [...rawFilms];
  if (cfg.preferAwarded) {
    ordered.sort((a, b) => {
      const awA = a.award || a.highlighted_industry_event_entry ? 1 : 0;
      const awB = b.award || b.highlighted_industry_event_entry ? 1 : 0;
      return awB - awA;
    });
  }

  const start = cfg.sliceStart || 0;
  let mapped = ordered.slice(start).map(f => mapMubiFilmRecord(f, categoryName, cfg));
  if (mapped.length === 0) {
    mapped = ordered.map(f => mapMubiFilmRecord(f, categoryName, cfg));
  }

  let skippedDeletedNoImage = 0;
  if (deletedNoImageSet && deletedNoImageSet.size > 0) {
    const filtered = [];
    for (const it of mapped) {
      const hasImg = Boolean(it.imageUrl || (Array.isArray(it.images) && it.images.length > 0));
      if (!hasImg) {
        const canon = it.sourceUrl ? normalizeCanonicalUrl(it.sourceUrl) : "";
        const mubiTitleKey = `mubi film önerileri::${categoryName.trim().toLowerCase()}::${String(it.title || "")
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase()}`;
        if (deletedNoImageSet.has(canon) || deletedNoImageSet.has(it.id) || deletedNoImageSet.has(mubiTitleKey)) {
          skippedDeletedNoImage++;
          continue;
        }
      }
      filtered.push(it);
    }
    mapped = filtered;
  }

  return { ok: true, category: categoryName, items: mapped.slice(0, maxFilms), skippedDeletedNoImage };
}

async function fetchMubiCollections(
  source,
  knownUrlSet = new Set(),
  populatedCategories = new Set(),
  requestedCategories = null,
  deletedNoImageSet = null
) {
  const defaultCore = ["Öne Çıkanlar", "MUBİ'de Yeni", "MUBİ Sunumları", "Popüler"];
  const targetCategories =
    Array.isArray(requestedCategories) && requestedCategories.length > 0
      ? requestedCategories.filter(c => Boolean(MUBI_CATEGORY_MAP[c])).slice(0, 6)
      : defaultCore;

  const deadlineAt = IS_NETLIFY_PROD ? Date.now() + 6800 : null;
  let skippedCount = 0;
  let fetchedCats = 0;
  const emptyCategories = [];

  const catResults = await runWithConcurrencyPool(
    targetCategories.map((catName, idx) => async () => {
      if (deadlineAt && Date.now() > deadlineAt) return [];
      if (idx > 0) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
      const res = await fetchSingleMubiCategory(catName, 6, deletedNoImageSet);
      skippedCount += Number(res.skippedDeletedNoImage) || 0;
      if (res.empty) {
        emptyCategories.push(catName);
        return [];
      }
      if (!res.ok) return [];
      fetchedCats++;
      const isAlreadyPopulated = populatedCategories.has(catName);
      const unseen = [];
      for (const it of res.items) {
        if (isAlreadyPopulated && isKnownUrl(it.sourceUrl, knownUrlSet)) {
          skippedCount++;
          continue;
        }
        unseen.push(it);
      }
      return unseen;
    }),
    1
  );

  const items = catResults.flat();
  if (fetchedCats === 0 && emptyCategories.length === 0 && items.length === 0 && skippedCount === 0) {
    return {
      sourceStatus: {
        id: source.id,
        domain: source.domain,
        status: "error",
        error: "MUBİ Türkiye kategorilerine erişilemedi"
      },
      items: []
    };
  }

  return {
    sourceStatus: {
      id: source.id,
      domain: source.domain,
      status: "ok",
      fetchedCount: items.length,
      skippedCount,
      ...(emptyCategories.length > 0 ? { emptyCategories } : {})
    },
    items
  };
}

async function checkSingleSource(
  source,
  knownUrlSet = new Set(),
  populatedMubiSet = new Set(),
  requestedMubiCategories = null,
  deletedNoImageSet = null
) {
  if (source.mode === "mubi_collections") {
    return fetchMubiCollections(source, knownUrlSet, populatedMubiSet, requestedMubiCategories, deletedNoImageSet);
  }
  let res = await fetchTextWithTimeout(source.url, LISTING_TIMEOUT_MS);
  if (!res.ok && source.id === "mubi" && (res.status === 405 || res.status === 429)) {
    await new Promise(resolve => setTimeout(resolve, 900));
    res = await fetchTextWithTimeout(source.url, LISTING_TIMEOUT_MS);
  }

  if (!res.ok) {
    // If primary URL failed but official fallback RSS URLs are configured, try them in order
    const fb = await tryFallbackRssFeeds(source, knownUrlSet);
    if (fb) return fb;
    return {
      sourceStatus: { id: source.id, domain: source.domain, status: "error", error: res.error },
      items: []
    };
  }

  // 1. RSS / XML feed
  if (source.mode === "rss" || res.contentType.includes("xml") || res.text.includes("<rss") || res.text.includes("<item>")) {
    const parsed = parseRssItems(res.text, source);
    if (parsed.length === 0) {
      const fb = await tryFallbackRssFeeds(source, knownUrlSet);
      if (fb) return fb;
    }
    const newRss = parsed.filter(it => !isKnownUrl(it.sourceUrl, knownUrlSet));
    const skippedCount = parsed.length - newRss.length;
    const rssItems = newRss.length > 0 ? await enrichRssItems(newRss) : [];
    return {
      sourceStatus: { id: source.id, domain: source.domain, status: "ok", fetchedCount: rssItems.length, skippedCount },
      items: rssItems
    };
  }

  // 2. HTML listing page -> extract detail links and crawl only unseen detail pages in parallel
  const detailLinks = extractDetailLinks(res.text, res.finalUrl, source);
  if (detailLinks.length > 0) {
    const newLinks = detailLinks.filter(link => !isKnownUrl(link, knownUrlSet));
    const skippedCount = detailLinks.length - newLinks.length;
    if (newLinks.length === 0) {
      return {
        sourceStatus: { id: source.id, domain: source.domain, status: "ok", fetchedCount: 0, skippedCount },
        items: []
      };
    }
    const detailResults = await Promise.all(
      newLinks.map(async link => {
        const dRes = await fetchTextWithTimeout(link, DETAIL_TIMEOUT_MS);
        if (!dRes.ok) return null;
        return parseDetailPage(dRes.text, dRes.finalUrl || link, source);
      })
    );
    const items = detailResults.filter(Boolean);
    if (items.length > 0 || skippedCount > 0) {
      return {
        sourceStatus: { id: source.id, domain: source.domain, status: "ok", fetchedCount: items.length, skippedCount },
        items
      };
    }
  }

  // 3. Fallback RSS if listing page is JS-rendered (e.g. Sundance Highlights)
  const fb = await tryFallbackRssFeeds(source, knownUrlSet);
  if (fb) return fb;

  // 4. Final fallback: parse the listing page itself (skip if already known)
  if (isKnownUrl(res.finalUrl, knownUrlSet)) {
    return {
      sourceStatus: { id: source.id, domain: source.domain, status: "ok", fetchedCount: 0, skippedCount: 1 },
      items: []
    };
  }
  const single = parseDetailPage(res.text, res.finalUrl, source);
  const fallbackItems = single ? [single] : [];
  return {
    sourceStatus: { id: source.id, domain: source.domain, status: "ok", fetchedCount: fallbackItems.length, skippedCount: 0 },
    items: fallbackItems
  };
}

function extractJsonArray(rawText) {
  const cleaned = String(rawText || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) return parsed;
    if (parsed && Array.isArray(parsed.items)) return parsed.items;
    if (parsed && typeof parsed === "object" && parsed.id) return [parsed];
  } catch {
    // Try extracting the outermost JSON array slice if extra prose surrounds it
    const start = cleaned.indexOf("[");
    const end = cleaned.lastIndexOf("]");
    if (start !== -1 && end > start) {
      try {
        const sliced = JSON.parse(cleaned.slice(start, end + 1));
        if (Array.isArray(sliced)) return sliced;
      } catch {
        // ignore
      }
    }
  }
  return [];
}

function isLikelyTurkishText(title, content) {
  const sample = `${title || ""} ${(content || "").slice(0, 600)}`;
  const trCharMatches = sample.match(/[ğĞşŞıİçÇöÖüÜ]/g) || [];
  const trWordMatches =
    sample.match(/\b(ve|ile|için|bir|olan|sinema|film|festivali|ödül|yönetmen|gösterim|başvuru|programı|yarışma)\b/gi) || [];
  const enWordMatches =
    sample.match(/\b(the|and|for|with|from|of|in|to|about|after|before|between|into|his|her|their|who|which|is|are|was|were|a|an)\b/gi) || [];
  if (enWordMatches.length >= 3 && trCharMatches.length < 2) {
    return false;
  }
  return trCharMatches.length >= 3 && trWordMatches.length >= 2;
}

async function translateBatch(batch, apiKey, maxContentChars = 2200, timeoutMsOverride = null, maxAttemptsOverride = null, deadlineAt = null) {
  const compactInput = batch.map(it => ({
    id: it.id,
    title: it.title,
    content: truncateAtParagraphBoundary(it.content || it.synopsis || it.summary, maxContentChars)
  }));

  const result = await callGeminiWithFallback({
    apiKey,
    systemInstruction:
      'Sen CINEMAG sinema editörüsün. Sana verilen JSON dizisindeki yabancı dildeki (İngilizce, İtalyanca, Fransızca, Baskça, Almanca, Felemenkçe vb.) sinema haber başlıklarını ("title") ve tam gövde metinlerini ("content") eksiksiz, doğal ve akıcı Türkçe gazetecilik diline çevir. Özel isimleri (film/kişi/festival adları) doğru koru, paragraf ayracı olarak "\\n\\n" yapısını koru; metni özetleyip kısaltma veya yeni bilgi uydurma. Yanıt olarak YALNIZCA geçerli bir JSON dizisi döndür: [{"id":"...","title":"Türkçe başlık","content":"Tam Türkçe metin"}].',
    userText: JSON.stringify(compactInput),
    expectJson: true,
    maxOutputTokens: IS_NETLIFY_PROD ? 4096 : 8192,
    timeoutMs: timeoutMsOverride || (IS_NETLIFY_PROD ? 5500 : 35000),
    maxAttempts: maxAttemptsOverride || (IS_NETLIFY_PROD ? 2 : 6),
    deadlineAt
  });

  if (!result.ok) {
    return { items: [], model: null, error: result.error || "Gemini çeviri hatası" };
  }
  const parsed = extractJsonArray(result.text);
  return { items: parsed, model: result.model || null, error: null };
}

async function runWithConcurrencyPool(tasks, concurrency = 4) {
  const results = new Array(tasks.length);
  let nextIdx = 0;
  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= tasks.length) break;
      results[idx] = await tasks[idx]();
    }
  }
  const workerCount = Math.min(concurrency, tasks.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

async function translateItemsToTurkish(items, startedAt = Date.now(), { dedicated = false, compactBatch = false } = {}) {
  const turkishSources = new Set([
    "MUBİ Türkiye Koleksiyonları",
    "Film Hafızası",
    "İstanbul Film Festivali (İKSV)",
    "Köprüde Buluşmalar (İKSV)",
    "Antalya Altın Portakal",
    "Ankara Film Festivali",
    "Adana Altın Koza",
    "TRT 12 Punto",
    "Altyazı Sinema Dergisi",
    "Beyazperde"
  ]);

  const toTranslate = items.filter(it => {
    if (!turkishSources.has(it.source)) return true;
    // Even for Turkish sources, translate if an announcement is published in a foreign language
    return !isLikelyTurkishText(it.title, it.content || it.summary);
  });

  if (toTranslate.length === 0) {
    return {
      items,
      translation: {
        enabled: Boolean(getEnvValue("GEMINI_API_KEY")),
        totalForeignCount: 0,
        translatedCount: 0,
        failedCount: 0,
        model: null
      }
    };
  }

  const apiKey = getEnvValue("GEMINI_API_KEY");
  if (!apiKey) {
    return {
      items,
      translation: {
        enabled: false,
        reason: "GEMINI_API_KEY tanımlı değil (.env veya Netlify Environment Variables).",
        totalForeignCount: toTranslate.length,
        translatedCount: 0,
        failedCount: toTranslate.length,
        model: null
      }
    };
  }

  const remainingMs = 8600 - (Date.now() - startedAt);
  if (IS_NETLIFY_PROD && remainingMs < 1800) {
    return {
      items,
      translation: {
        enabled: true,
        totalForeignCount: toTranslate.length,
        translatedCount: 0,
        failedCount: toTranslate.length,
        model: null
      }
    };
  }

  // Dedicated translate_items uses deadline-aware 7.8s primary + multi-model fallback inside Netlify's 8.5s ceiling
  const deadlineAt = IS_NETLIFY_PROD ? startedAt + 8500 : null;
  const BATCH_SIZE = compactBatch ? 4 : IS_NETLIFY_PROD || dedicated ? 1 : 3;
  const CONCURRENCY = compactBatch ? 2 : dedicated ? (IS_NETLIFY_PROD ? 3 : 4) : IS_NETLIFY_PROD ? 6 : 4;
  const CONTENT_LIMIT = compactBatch ? 900 : dedicated ? 1600 : IS_NETLIFY_PROD ? 1500 : 2200;
  const callTimeout = IS_NETLIFY_PROD
    ? compactBatch
      ? Math.min(6800, Math.max(2500, 8600 - (Date.now() - startedAt)))
      : dedicated
        ? 7800
        : Math.min(5800, remainingMs)
    : 35000;
  const maxAttempts = IS_NETLIFY_PROD ? (dedicated ? 3 : 2) : 6;

  const batches = [];
  for (let i = 0; i < toTranslate.length; i += BATCH_SIZE) {
    batches.push(toTranslate.slice(i, i + BATCH_SIZE));
  }

  const batchResults = await runWithConcurrencyPool(
    batches.map(b => () => translateBatch(b, apiKey, CONTENT_LIMIT, callTimeout, maxAttempts, deadlineAt)),
    CONCURRENCY
  );

  const map = new Map();
  let usedModel = null;
  for (const br of batchResults) {
    if (br.model && !usedModel) usedModel = br.model;
    for (const t of br.items || []) {
      if (t && t.id && (t.title || t.content)) {
        map.set(t.id, t);
      }
    }
  }

  // Automatic single-item retry for any item missed in batch pass (respecting Netlify 10s limit)
  const missingItems = toTranslate.filter(it => !map.has(it.id));
  const canRetry = !IS_NETLIFY_PROD || Date.now() - startedAt < 5800;
  if (missingItems.length > 0 && canRetry) {
    const retryTimeout = IS_NETLIFY_PROD ? Math.max(1200, Math.min(3000, 8500 - (Date.now() - startedAt))) : 35000;
    const retryResults = await runWithConcurrencyPool(
      missingItems.map(it => () => translateBatch([it], apiKey, 1400, retryTimeout, IS_NETLIFY_PROD ? 2 : 6, deadlineAt)),
      3
    );
    for (const rr of retryResults) {
      if (rr.model && !usedModel) usedModel = rr.model;
      for (const t of rr.items || []) {
        if (t && t.id && (t.title || t.content)) {
          map.set(t.id, t);
        }
      }
    }
  }

  let translatedCount = 0;
  const finalItems = items.map(it => {
    const tr = map.get(it.id);
    if (!tr) return it;
    const translatedTitle = String(tr.title || "").trim() || it.title;
    const translatedContent = String(tr.content || "").trim() || it.content || it.summary;
    translatedCount += 1;
    return {
      ...it,
      title: translatedTitle,
      content: translatedContent,
      summary: makeShortSummary(translatedContent, it.summary),
      ...(it.type === "mubi" ? { synopsis: translatedContent } : {}),
      translatedByGemini: true
    };
  });

  return {
    items: finalItems,
    translation: {
      enabled: true,
      totalForeignCount: toTranslate.length,
      translatedCount,
      failedCount: Math.max(0, toTranslate.length - translatedCount),
      model: usedModel
    }
  };
}

export default async function handler(req) {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Yalnızca POST isteği desteklenir." }, 405);
  }

  const user = getAuthenticatedUser(req);
  if (!user) {
    return jsonResponse({ error: "Senkronizasyon için oturum açmanız gerekir." }, 401);
  }

  let body = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const startedAt = Date.now();

  if (body?.trigger === "fetch_mubi_category") {
    const category = String(body?.category || "").trim();
    if (!category || !MUBI_CATEGORY_MAP[category]) {
      return jsonResponse({ error: "Geçersiz veya tanımsız MUBİ kategorisi.", items: [] }, 400);
    }
    const maxFilms = Math.max(1, Math.min(12, Number(body?.limit) || 8));
    const catRes = await fetchSingleMubiCategory(category, maxFilms);
    let finalItems = catRes.items;
    let translation = null;
    if (catRes.ok && catRes.items.length > 0 && body?.skipTranslate !== true) {
      const trOut = await translateItemsToTurkish(catRes.items, startedAt, { compactBatch: true });
      finalItems = trOut.items;
      translation = trOut.translation;
    }
    return jsonResponse(
      {
        syncedAt: new Date().toISOString(),
        category,
        ok: catRes.ok,
        empty: Boolean(catRes.empty),
        items: finalItems,
        ...(translation ? { translation } : {}),
        ...(catRes.error ? { error: catRes.error } : {})
      },
      catRes.ok ? 200 : 502
    );
  }

  if (user.role !== "editor") {
    return jsonResponse(
      { error: "Misafir oturumu yalnızca önizleme yetkisine sahiptir. Manuel YENİLE işlemi için editör hesabıyla giriş yapın." },
      403
    );
  }

  if (body?.trigger === "translate_items") {
    const rawList = Array.isArray(body?.items) ? body.items.slice(0, 8) : [];
    if (rawList.length === 0) {
      return jsonResponse({ translatedAt: new Date().toISOString(), items: [], translation: { enabled: true, totalForeignCount: 0, translatedCount: 0, failedCount: 0, model: null } });
    }
    const { items, translation } = await translateItemsToTurkish(rawList, startedAt, { dedicated: true });
    return jsonResponse({
      translatedAt: new Date().toISOString(),
      items,
      translation
    });
  }

  if (body?.trigger !== "manual_yenile_button") {
    return jsonResponse(
      { error: "Senkronizasyon yalnızca manuel YENİLE tetikleyicisi ile çalıştırılabilir." },
      400
    );
  }

  const requestedIds = Array.isArray(body?.sourceIds)
    ? new Set(body.sourceIds.map(id => String(id || "").trim()).filter(Boolean))
    : null;
  const targetSources =
    requestedIds && requestedIds.size > 0
      ? OFFICIAL_SOURCES.filter(src => requestedIds.has(src.id))
      : OFFICIAL_SOURCES;

  const knownUrlSet = new Set(
    (Array.isArray(body?.knownUrls) ? body.knownUrls : [])
      .map(u => normalizeCanonicalUrl(u))
      .filter(Boolean)
  );
  const populatedMubiSet = new Set(
    (Array.isArray(body?.populatedMubiCategories) ? body.populatedMubiCategories : [])
      .map(c => String(c || "").trim())
      .filter(Boolean)
  );
  const requestedMubiCategories = Array.isArray(body?.mubiCategories)
    ? body.mubiCategories.map(c => String(c || "").trim()).filter(Boolean)
    : null;
  const deletedNoImageSet = new Set(
    (Array.isArray(body?.deletedNoImageUrls) ? body.deletedNoImageUrls : [])
      .map(u => normalizeCanonicalUrl(u) || String(u || "").trim())
      .filter(Boolean)
  );

  const results = await Promise.all(
    targetSources.map(src =>
      checkSingleSource(src, knownUrlSet, populatedMubiSet, requestedMubiCategories, deletedNoImageSet)
    )
  );

  if (deletedNoImageSet.size > 0) {
    for (const r of results) {
      if (!Array.isArray(r.items) || r.items.length === 0) continue;
      const beforeLen = r.items.length;
      r.items = r.items.filter(it => {
        const hasImg = Boolean(
          String(it.imageUrl || "").trim() || (Array.isArray(it.images) && it.images.some(Boolean))
        );
        if (hasImg) return true;
        const canon = it.sourceUrl ? normalizeCanonicalUrl(it.sourceUrl) : "";
        return !(deletedNoImageSet.has(canon) || deletedNoImageSet.has(it.id));
      });
      const dropped = beforeLen - r.items.length;
      if (dropped > 0 && r.sourceStatus) {
        r.sourceStatus.fetchedCount = Math.max(0, (Number(r.sourceStatus.fetchedCount) || 0) - dropped);
        r.sourceStatus.skippedCount = (Number(r.sourceStatus.skippedCount) || 0) + dropped;
      }
    }
  }

  const sources = results.map(r => r.sourceStatus);
  const rawItems = results.flatMap(r => r.items);
  const skipTranslate = body?.skipTranslate === true;
  const { items, translation } =
    rawItems.length > 0 && !skipTranslate
      ? await translateItemsToTurkish(rawItems, startedAt)
      : {
          items: rawItems,
          translation: {
            enabled: Boolean(getEnvValue("GEMINI_API_KEY")),
            ...(skipTranslate ? { skipped: true } : {}),
            totalForeignCount: 0,
            translatedCount: 0,
            failedCount: 0,
            model: null
          }
        };

  return jsonResponse({
    syncedAt: new Date().toISOString(),
    sources,
    items,
    translation
  });
}
