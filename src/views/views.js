import { iconArrowUpRight, iconSparkle } from "../components/icons.js";
import { MUBI_CATEGORIES } from "../data/constants.js";
import { CinemagDB } from "../db/cinemagDB.js";
import { escapeHtml, formatDateTR } from "../utils/helpers.js";

function splitTags(str) {
  return String(str || "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
}

const ITEMS_PER_PAGE = 10;
const ITEMS_PER_PAGE_GRID_3 = 9;

function paginateList(items, state, pageKey, pageSize = ITEMS_PER_PAGE) {
  const perPage = Math.max(1, Number(pageSize) || ITEMS_PER_PAGE);
  const total = Array.isArray(items) ? items.length : 0;
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const rawPage = Number(state?.pages?.[pageKey] || 1);
  const currentPage = Math.min(Math.max(1, Number.isFinite(rawPage) ? Math.floor(rawPage) : 1), totalPages);
  const startIdx = (currentPage - 1) * perPage;
  const endIdx = Math.min(startIdx + perPage, total);
  return {
    items: (items || []).slice(startIdx, endIdx),
    total,
    totalPages,
    currentPage,
    startIdx,
    endIdx
  };
}

function buildPageWindow(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push("...");
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < total - 1) pages.push("...");
  pages.push(total);
  return pages;
}

function renderPaginationControls(pageInfo, pageKey) {
  if (!pageInfo || pageInfo.totalPages <= 1) return "";
  const { currentPage, totalPages, startIdx, endIdx, total } = pageInfo;
  const windowPages = buildPageWindow(currentPage, totalPages);

  return `
    <nav aria-label="Sayfalama" class="pt-4 mt-2 border-t border-bg-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <p class="caption-4 text-ink-secondary">
        Gösterilen: <strong class="font-mono text-ink-primary">${startIdx + 1}–${endIdx}</strong> / <strong class="font-mono text-ink-primary">${total}</strong> içerik
        <span class="mx-1.5 text-bg-muted">·</span>
        Sayfa <strong class="font-mono text-ink-primary">${currentPage}</strong> / ${totalPages}
      </p>
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-page-key="${escapeHtml(pageKey)}"
          data-page-num="${Math.max(1, currentPage - 1)}"
          ${currentPage <= 1 ? "disabled" : ""}
          class="min-h-[38px] px-3 py-1.5 rounded-lg border caption-3 transition-colors duration-200 ${currentPage <= 1
            ? "bg-bg-surface border-bg-elevated text-ink-secondary/50 cursor-not-allowed"
            : "bg-bg-base border-bg-elevated text-ink-primary hover:border-accent-gold"
          }"
        >
          ← Önceki
        </button>
        ${windowPages
          .map(p =>
            p === "..."
              ? `<span class="px-2 caption-4 text-ink-secondary select-none">…</span>`
              : `<button
                  type="button"
                  data-page-key="${escapeHtml(pageKey)}"
                  data-page-num="${p}"
                  aria-current="${p === currentPage ? "page" : "false"}"
                  class="min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded-lg border font-mono caption-3 transition-colors duration-200 ${p === currentPage
                    ? "bg-accent-crimson border-accent-crimson text-white font-semibold"
                    : "bg-bg-base border-bg-elevated text-ink-secondary hover:text-ink-primary hover:border-accent-gold"
                  }"
                >${p}</button>`
          )
          .join("")}
        <button
          type="button"
          data-page-key="${escapeHtml(pageKey)}"
          data-page-num="${Math.min(totalPages, currentPage + 1)}"
          ${currentPage >= totalPages ? "disabled" : ""}
          class="min-h-[38px] px-3 py-1.5 rounded-lg border caption-3 transition-colors duration-200 ${currentPage >= totalPages
            ? "bg-bg-surface border-bg-elevated text-ink-secondary/50 cursor-not-allowed"
            : "bg-bg-base border-bg-elevated text-ink-primary hover:border-accent-gold"
          }"
        >
          Sonraki →
        </button>
      </div>
    </nav>
  `;
}

/* ==================== SHARED CARD RENDERERS ==================== */

function renderAdminIssueBadges(item) {
  if (!CinemagDB.canWrite) return "";
  const missingImage = !String(item?.imageUrl || "").trim();
  const bodyLen = String(item?.content || item?.synopsis || item?.summary || item?.purpose || "").trim().length;
  const missingContent = bodyLen < 40;
  if (!missingImage && !missingContent) return "";
  return [
    missingImage
      ? `<span class="px-2 py-0.5 rounded-md bg-bg-warm border border-accent-crimson/40 caption-5 text-accent-crimson font-medium">Görsel Yok</span>`
      : "",
    missingContent
      ? `<span class="px-2 py-0.5 rounded-md bg-bg-warm border border-accent-crimson/40 caption-5 text-accent-crimson font-medium">İçerik Eksik</span>`
      : ""
  ]
    .filter(Boolean)
    .join("");
}

function renderMubiCard(film) {
  const awards = splitTags(film.awards);
  const festivals = splitTags(film.festivals);
  const hasIg = Boolean(CinemagDB.getLatestInstagramDraftForItem(film.id));
  const metaParts = [
    film.year ? `<span class="font-mono caption-4 text-ink-secondary">${escapeHtml(film.year)}</span>` : "",
    film.duration ? `<span class="font-mono caption-5 text-ink-secondary">${escapeHtml(film.duration)}</span>` : "",
    film.rating ? `<span class="px-2 py-0.5 rounded-full bg-bg-warm text-accent-gold font-mono caption-5 font-medium">★ ${escapeHtml(film.rating)}</span>` : ""
  ].filter(Boolean).join("");

  return `
    <article
      data-open-article="${escapeHtml(film.id)}"
      tabindex="0"
      role="button"
      class="cursor-pointer group rounded-2xl bg-bg-base border border-bg-elevated hover:border-bg-muted transition-all duration-300 ease-editorial overflow-hidden flex flex-col justify-between shadow-sm"
    >
      ${film.imageUrl
        ? `<div class="relative aspect-video w-full overflow-hidden bg-bg-surface border-b border-bg-elevated">
            <img
              src="${escapeHtml(film.imageUrl)}"
              alt="${escapeHtml(film.title)}"
              loading="lazy"
              referrerpolicy="no-referrer"
              onerror="this.parentElement.style.display='none'"
              class="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-editorial"
            />
          </div>`
        : ""
      }
      <div class="p-6 space-y-4 flex-1 flex flex-col justify-between">
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="caption-3 text-accent-crimson">${escapeHtml(film.subCategory)}</span>
              ${metaParts}
              <span class="px-2.5 py-0.5 rounded-full bg-bg-surface text-ink-secondary caption-5">MUBİ Seçkisi</span>
              ${hasIg ? `<span class="px-2.5 py-0.5 rounded-full bg-bg-warm text-accent-gold caption-5 font-medium">IG Hazır</span>` : ""}
              ${renderAdminIssueBadges(film)}
            </div>
            <button
              type="button"
              data-stop-prop
              data-open-ig="${escapeHtml(film.id)}"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-base hover:bg-bg-surface border border-bg-elevated hover:border-accent-crimson caption-3 text-ink-primary transition-colors duration-300"
            >
              ${iconSparkle("w-3.5 h-3.5 text-accent-crimson")}
              <span>IG Metni</span>
            </button>
          </div>

          <div class="space-y-1">
            <h3 class="heading-4 text-ink-primary group-hover:text-accent-crimson transition-colors duration-300">
              ${escapeHtml(film.title)}
              ${film.originalTitle && film.originalTitle !== film.title
          ? `<span class="font-sans text-sm font-normal text-ink-secondary ml-2">${escapeHtml(film.originalTitle)}</span>`
          : ""
        }
            </h3>
            <p class="caption-1 text-ink-secondary">
              <strong class="text-ink-primary font-semibold">Yönetmen:</strong> ${escapeHtml(film.director)}
              ${film.country ? `<span class="mx-2 text-bg-muted">·</span>${escapeHtml(film.country)}` : ""}
              ${film.genres ? `<span class="mx-2 text-bg-muted">·</span>${escapeHtml(film.genres)}` : ""}
            </p>
          </div>

          <p class="body-3 text-ink-secondary line-clamp-3">${escapeHtml(film.synopsis)}</p>
        </div>

        <div class="space-y-4">
          ${awards.length > 0 || festivals.length > 0
            ? `<div class="pt-4 border-t border-bg-elevated grid grid-cols-1 md:grid-cols-2 gap-4">
                ${awards.length > 0
                  ? `<div class="space-y-2">
                      <p class="caption-5 uppercase tracking-wider text-ink-secondary">Aldığı Ödüller</p>
                      <div class="flex flex-wrap gap-1.5">
                        ${awards.map(a => `<span class="px-2.5 py-1 rounded-lg bg-bg-warm text-accent-gold caption-5 font-medium">${escapeHtml(a)}</span>`).join("")}
                      </div>
                    </div>`
                  : ""
                }
                ${festivals.length > 0
                  ? `<div class="space-y-2">
                      <p class="caption-5 uppercase tracking-wider text-ink-secondary">Yarıştığı Festivaller</p>
                      <div class="flex flex-wrap gap-1.5">
                        ${festivals.map(f => `<span class="px-2.5 py-1 rounded-lg bg-bg-surface text-ink-secondary caption-5">${escapeHtml(f)}</span>`).join("")}
                      </div>
                    </div>`
                  : ""
                }
              </div>`
            : ""
          }

          <div class="pt-3 border-t border-bg-elevated flex items-center justify-between gap-2">
            ${film.sourceUrl
              ? `<a href="${escapeHtml(film.sourceUrl)}" target="_blank" rel="noopener noreferrer" data-stop-prop class="inline-flex items-center gap-1 caption-4 text-ink-secondary hover:text-accent-gold transition-colors duration-300">MUBİ'de Aç ${iconArrowUpRight("w-3.5 h-3.5")}</a>`
              : `<span class="caption-5 text-ink-secondary">MUBİ Türkiye Seçkisi</span>`
            }
            <div class="flex items-center gap-3">
              ${CinemagDB.canWrite
                ? `<button type="button" data-stop-prop data-delete-article="${escapeHtml(film.id)}" class="button-xsm text-ink-secondary hover:text-accent-crimson transition-colors duration-200" title="İçeriği kalıcı olarak sil">Sil</button>`
                : ""
              }
              <span class="caption-3 text-accent-crimson group-hover:translate-x-0.5 transition-transform duration-300">İncele →</span>
            </div>
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderFundCard(fund) {
  const isIntl = fund.scope === "Uluslararası";
  return `
    <article
      data-open-article="${escapeHtml(fund.id)}"
      tabindex="0"
      role="button"
      class="cursor-pointer group rounded-xl bg-bg-base border border-bg-elevated hover:border-accent-gold transition-all duration-300 ease-editorial p-5 flex flex-col justify-between gap-4"
    >
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="px-3 py-1 rounded-full caption-3 uppercase tracking-wider border ${isIntl
      ? "bg-bg-surface text-ink-primary border-bg-muted"
      : "bg-bg-warm text-accent-gold border-accent-gold"
    }">
            ${isIntl ? "Uluslararası Fon" : "Ulusal Destek"}
          </span>
          <span class="caption-4 text-accent-gold">${escapeHtml(fund.publishDate)}</span>
        </div>
        <h3 class="heading-6 text-ink-primary group-hover:text-accent-gold transition-colors duration-300">
          ${escapeHtml(fund.title)}
        </h3>
        <p class="title-4 text-ink-primary">${escapeHtml(fund.institution)}</p>
        <p class="body-6 text-ink-secondary line-clamp-3">${escapeHtml(fund.purpose)}</p>
      </div>

      <div class="pt-3 border-t border-bg-elevated space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div class="p-3 rounded-lg bg-bg-surface border border-bg-elevated">
            <span class="caption-5 text-ink-secondary block">Maddi destek</span>
            <span class="caption-4 text-ink-primary line-clamp-1 mt-0.5">${escapeHtml(fund.amount)}</span>
          </div>
          <div class="p-3 rounded-lg bg-bg-surface border border-bg-elevated">
            <span class="caption-5 text-ink-secondary block">Başvuru takvimi</span>
            <span class="caption-4 text-ink-primary line-clamp-1 mt-0.5">${escapeHtml(fund.dates)}</span>
          </div>
        </div>
        <div class="flex items-center justify-between pt-1">
          <a
            href="${escapeHtml(fund.sourceUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            data-stop-prop
            class="inline-flex items-center gap-1 caption-4 text-ink-secondary hover:text-accent-gold underline underline-offset-4 truncate max-w-[65%]"
          >
            <span>Resmî başvuru sayfası</span>
            ${iconArrowUpRight()}
          </a>
          <span class="button-xsm text-accent-crimson group-hover:text-ink-primary shrink-0 transition-colors duration-300">Tüm koşullar →</span>
        </div>
      </div>
    </article>
  `;
}

function renderAnimeCard(film) {
  const awards = splitTags(film.awards);
  const festivals = splitTags(film.festivals);
  const hasIg = Boolean(CinemagDB.getLatestInstagramDraftForItem(film.id));

  return `
    <article
      data-open-article="${escapeHtml(film.id)}"
      tabindex="0"
      role="button"
      class="cursor-pointer group rounded-2xl bg-bg-base border border-bg-elevated hover:border-bg-muted transition-all duration-300 ease-editorial p-6 space-y-4 shadow-sm"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <span class="font-mono caption-3 text-accent-crimson">#${String(film.rank || "").padStart(2, "0")}</span>
          <span class="font-mono caption-4 text-ink-secondary">${escapeHtml(film.year)}</span>
          <span class="px-2.5 py-0.5 rounded-full bg-bg-surface text-ink-secondary caption-5">Rotten Tomatoes</span>
          ${hasIg ? `<span class="px-2.5 py-0.5 rounded-full bg-bg-warm text-accent-gold caption-5 font-medium">IG Hazır</span>` : ""}
          ${renderAdminIssueBadges(film)}
        </div>
        <div class="flex items-center gap-2">
          ${CinemagDB.canWrite
            ? `<button type="button" data-stop-prop data-delete-article="${escapeHtml(film.id)}" class="px-2.5 py-1.5 rounded-xl border border-bg-elevated hover:border-accent-crimson caption-4 text-ink-secondary hover:text-accent-crimson transition-colors duration-200" title="İçeriği kalıcı olarak sil">Sil</button>`
            : ""
          }
          <button
            type="button"
            data-stop-prop
            data-open-ig="${escapeHtml(film.id)}"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-bg-base hover:bg-bg-surface border border-bg-elevated hover:border-accent-crimson caption-3 text-ink-primary transition-colors duration-300"
          >
            ${iconSparkle("w-3.5 h-3.5 text-accent-crimson")}
            <span>IG Metni</span>
          </button>
        </div>
      </div>

      <div class="space-y-1">
        <h3 class="heading-4 text-ink-primary group-hover:text-accent-crimson transition-colors duration-300">
          ${escapeHtml(film.title)}
          ${film.originalTitle && film.originalTitle !== film.title
      ? `<span class="font-sans text-sm font-normal text-ink-secondary ml-2">${escapeHtml(film.originalTitle)}</span>`
      : ""
    }
        </h3>
        <p class="caption-1 text-ink-secondary">
          <strong class="text-ink-primary font-semibold">Yönetmen:</strong> ${escapeHtml(film.director)}
          <span class="mx-2 text-bg-muted">·</span>
          ${escapeHtml(film.country)}
        </p>
      </div>

      <p class="body-3 text-ink-secondary">${escapeHtml(film.synopsis)}</p>

      <div class="pt-4 border-t border-bg-elevated grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="space-y-2">
          <p class="caption-5 uppercase tracking-wider text-ink-secondary">Aldığı Ödüller</p>
          <div class="flex flex-wrap gap-1.5">
            ${awards
      .map(
        a =>
          `<span class="px-2.5 py-1 rounded-lg bg-bg-warm text-accent-gold caption-5 font-medium">${escapeHtml(a)}</span>`
      )
      .join("")}
          </div>
        </div>
        <div class="space-y-2">
          <p class="caption-5 uppercase tracking-wider text-ink-secondary">Festivaller ve Gösterimler</p>
          <div class="flex flex-wrap gap-1.5">
            ${festivals
      .map(
        f =>
          `<span class="px-2.5 py-1 rounded-lg bg-bg-surface text-ink-secondary caption-5">${escapeHtml(f)}</span>`
      )
      .join("")}
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderNewsArticleCard(article) {
  const imgCount = Array.isArray(article.images) ? article.images.length : 0;
  const vidCount = Array.isArray(article.videos) ? article.videos.length : 0;
  const linkCount = Array.isArray(article.links) ? article.links.length : 0;

  return `
    <article
      data-open-article="${escapeHtml(article.id)}"
      tabindex="0"
      role="button"
      class="cursor-pointer group rounded-xl bg-bg-base border border-bg-elevated hover:border-accent-gold p-5 flex flex-col justify-between gap-3 transition-all duration-300 ease-editorial"
    >
      <div class="space-y-2.5">
        ${article.imageUrl ? `
          <div class="overflow-hidden rounded-lg border border-bg-elevated bg-bg-surface mb-1">
            <img
              src="${escapeHtml(article.imageUrl)}"
              alt="${escapeHtml(article.title)}"
              loading="lazy"
              referrerpolicy="no-referrer"
              onerror="this.parentElement.style.display='none'"
              class="w-full aspect-[16/9] object-cover group-hover:scale-[1.02] transition-transform duration-300"
            />
          </div>
        ` : ""}
        <div class="flex items-center justify-between gap-2 caption-4 text-ink-secondary">
          <span class="caption-3 text-accent-gold truncate">${escapeHtml(article.source)}</span>
          <span class="font-mono shrink-0">${escapeHtml(article.publishDate || "")}</span>
        </div>
        <h3 class="heading-6 text-ink-primary group-hover:text-accent-gold transition-colors duration-300">
          ${escapeHtml(article.title)}
        </h3>
        <p class="body-6 text-ink-secondary line-clamp-3">
          ${escapeHtml(article.summary || article.synopsis || "")}
        </p>
        ${(vidCount > 0 || imgCount > 1 || linkCount > 0 || CinemagDB.canWrite) ? `
          <div class="flex flex-wrap items-center gap-1.5 pt-1">
            ${vidCount > 0 ? `<span class="px-2 py-0.5 rounded-md bg-bg-warm border border-accent-crimson/40 caption-5 text-accent-crimson">Video (${vidCount})</span>` : ""}
            ${imgCount > 1 ? `<span class="px-2 py-0.5 rounded-md bg-bg-surface border border-bg-elevated caption-5 text-ink-secondary">${imgCount} Görsel</span>` : ""}
            ${linkCount > 0 ? `<span class="px-2 py-0.5 rounded-md bg-bg-surface border border-bg-elevated caption-5 text-accent-gold">${linkCount} Bağlantı</span>` : ""}
            ${renderAdminIssueBadges(article)}
          </div>
        ` : ""}
      </div>
      <div class="pt-3 border-t border-bg-elevated flex items-center justify-between gap-2 caption-4">
        <a
          href="${escapeHtml(article.sourceUrl)}"
          target="_blank"
          rel="noopener noreferrer"
          data-stop-prop
          class="inline-flex items-center gap-1 text-ink-secondary hover:text-ink-primary underline underline-offset-4"
        >
          <span>Kaynak</span>
          ${iconArrowUpRight()}
        </a>
        <div class="flex items-center gap-3">
          ${CinemagDB.canWrite
            ? `<button type="button" data-stop-prop data-delete-article="${escapeHtml(article.id)}" class="button-xsm text-ink-secondary hover:text-accent-crimson transition-colors duration-200" title="İçeriği kalıcı olarak sil">Sil</button>`
            : ""
          }
          <button type="button" data-stop-prop data-open-ig="${escapeHtml(article.id)}" class="button-xsm text-accent-gold hover:text-ink-primary transition-colors duration-300">
            IG Post
          </button>
          <span class="button-xsm text-accent-crimson">Oku →</span>
        </div>
      </div>
    </article>
  `;
}

/* ==================== VIEW 1: ANA SAYFA ==================== */

export function renderHomeView(state) {
  const mubiFilms = CinemagDB.data.articles.filter(a => a.type === "mubi");
  const animeFilms = CinemagDB.data.articles.filter(a => a.type === "anime");
  const funds = CinemagDB.data.articles.filter(a => a.type === "fund");
  const festivals = CinemagDB.data.articles.filter(a => a.type === "festival");
  const newsItems = CinemagDB.data.articles.filter(a => a.type === "news");
  const archiveCount = CinemagDB.data.archive_records.length;
  const totalArticlesCount = CinemagDB.data.articles.length;
  const filmAnimeCount = CinemagDB.data.articles.filter(
    a =>
      a.type === "mubi" ||
      a.type === "anime" ||
      a.category === "MUBİ Film Önerileri" ||
      a.category === "Anime Sineması"
  ).length;
  const festivalFundCount = CinemagDB.data.articles.filter(
    a =>
      a.type === "festival" ||
      a.type === "fund" ||
      a.category === "Uluslararası Festivaller" ||
      a.category === "Türkiye'deki Festivaller" ||
      a.category === "Film Destek Fonları"
  ).length;

  const featuredMubi = mubiFilms.slice(0, 4);
  const featuredFunds = funds.slice(0, 4);
  const featuredAnime = animeFilms.slice(0, 4);
  const featuredNews = newsItems.slice(0, 6);
  const hasAnyContent = CinemagDB.data.articles.length > 0;

  return `
    <div class="space-y-10">
      <!-- Quick Inline Instagram Post Composer + Live Stats -->
      <section class="rounded-2xl bg-bg-base border border-bg-elevated p-6 sm:p-8 shadow-sm">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div class="lg:col-span-8 space-y-4">
            <div class="flex items-center justify-between gap-2">
              <h1 class="heading-4 text-ink-primary">Hızlı Instagram Postu Oluştur</h1>
            </div>

            <form id="home-ig-form" class="space-y-3">
              <input
                id="home-ig-title"
                type="text"
                placeholder="Film, festival veya haber başlığı (İngilizce veya Türkçe)"
                class="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl bg-bg-surface border border-bg-elevated focus:border-accent-crimson body-6 text-ink-primary placeholder-ink-secondary focus:outline-none transition-colors duration-300"
              />
              <textarea
                id="home-ig-text"
                rows="3"
                placeholder="Haber metnini veya film özetini buraya yapıştırın; Gemini Türkçeye çevirip 4:5 kapak, caption ve hashtag paketini hazırlasın..."
                class="w-full p-3.5 rounded-xl bg-bg-surface border border-bg-elevated focus:border-accent-crimson body-6 text-ink-primary placeholder-ink-secondary focus:outline-none transition-colors duration-300"
              ></textarea>

              <div class="p-3 rounded-xl bg-bg-surface border border-bg-elevated space-y-2.5">
                <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    id="home-ig-image-url"
                    type="url"
                    placeholder="Görsel URL yapıştır (https://...) veya bilgisayardan yükle"
                    class="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-bg-base border border-bg-elevated focus:border-accent-crimson caption-4 text-ink-primary placeholder-ink-secondary focus:outline-none"
                  />
                  <div class="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      data-home-ig-add-url
                      class="min-h-[38px] px-3 py-1.5 rounded-lg bg-bg-base hover:bg-bg-warm border border-bg-elevated hover:border-accent-gold caption-4 font-semibold text-ink-primary transition-colors"
                    >
                      URL Ekle
                    </button>
                    <label
                      for="home-ig-image-file"
                      class="cursor-pointer inline-flex items-center justify-center min-h-[38px] px-3 py-1.5 rounded-lg bg-bg-base hover:bg-bg-warm border border-bg-elevated hover:border-accent-crimson caption-4 font-semibold text-ink-primary transition-colors"
                    >
                      + Bilgisayardan
                    </label>
                    <input id="home-ig-image-file" type="file" accept="image/*" multiple class="hidden" />
                  </div>
                </div>
                <div id="home-ig-image-preview" class="${(state?.homeIgImages?.length || 0) > 0 ? "flex" : "hidden"} flex-wrap items-center gap-2"></div>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div class="flex flex-wrap items-center gap-2">
                  <select
                    id="home-ig-format"
                    aria-label="Instagram formatı"
                    class="min-h-[42px] px-3 py-2 rounded-xl bg-bg-surface border border-bg-elevated focus:border-accent-crimson caption-3 text-ink-primary focus:outline-none"
                  >
                    <option value="carousel">Carousel (5 Slayt)</option>
                    <option value="post">Tekil Post (4:5)</option>
                    <option value="reels">Reels / Story (9:16)</option>
                  </select>
                  <select
                    id="home-ig-tone"
                    aria-label="İçerik üslubu"
                    class="min-h-[42px] px-3 py-2 rounded-xl bg-bg-surface border border-bg-elevated focus:border-accent-crimson caption-3 text-ink-primary focus:outline-none"
                  >
                    <option value="editorial">Editöryel Dergi</option>
                    <option value="minimal">Minimalist</option>
                    <option value="engaging">Etkileşim</option>
                    <option value="bulletin">Haber Bülteni</option>
                  </select>
                </div>

                <button type="submit" data-home-ig-submit class="btn-primary">
                  ${iconSparkle("w-4 h-4")}
                  <span>Instagram Postu Oluştur</span>
                </button>
              </div>
            </form>
          </div>

          <!-- Live Stats Panel (Equal 2x2 Grid Stretched to Match Composer Height) -->
          <div class="lg:col-span-4 grid grid-cols-2 grid-rows-2 gap-3.5 h-full">
            <div class="p-5 rounded-xl bg-bg-surface border border-bg-elevated flex flex-col justify-between min-h-[120px]">
              <p class="caption-5 text-ink-secondary uppercase tracking-wider">Toplam İçerik</p>
              <p class="font-mono heading-3 text-ink-primary">${totalArticlesCount}</p>
            </div>
            <button type="button" data-nav="mubi" class="text-left p-5 rounded-xl bg-bg-surface border border-bg-elevated hover:border-accent-crimson transition-colors duration-300 flex flex-col justify-between min-h-[120px]">
              <p class="caption-5 text-ink-secondary uppercase tracking-wider">Film &amp; Anime</p>
              <p class="font-mono heading-3 text-ink-primary">${filmAnimeCount}</p>
            </button>
            <button type="button" data-nav="intl-festivals" class="text-left p-5 rounded-xl bg-bg-surface border border-bg-elevated hover:border-accent-crimson transition-colors duration-300 flex flex-col justify-between min-h-[120px]">
              <p class="caption-5 text-ink-secondary uppercase tracking-wider">Festival &amp; Fon</p>
              <p class="font-mono heading-3 text-ink-primary">${festivalFundCount}</p>
            </button>
            <button type="button" data-nav="archive" class="text-left p-5 rounded-xl bg-bg-surface border border-bg-elevated hover:border-accent-crimson transition-colors duration-300 flex flex-col justify-between min-h-[120px]">
              <p class="caption-5 text-ink-secondary uppercase tracking-wider">Arşiv</p>
              <p class="font-mono heading-3 text-ink-primary">${archiveCount}</p>
            </button>
          </div>
        </div>
      </section>

      ${!hasAnyContent
      ? `
            <section class="rounded-2xl bg-bg-base border border-bg-elevated p-10 text-center space-y-4 shadow-sm">
              <h2 class="heading-4 text-ink-primary">Henüz çekilmiş içerik yok</h2>
              <p class="body-6 text-ink-secondary max-w-md mx-auto">
                Sol alttaki Yenile butonuna basarak 19 resmî kaynaktan güncel sinema içeriklerini çekebilirsiniz.
              </p>
              <div>
                <button type="button" data-trigger-refresh class="btn-primary">
                  Yenile
                </button>
              </div>
            </section>
          `
      : ""
    }

      ${featuredNews.length > 0
      ? `
            <section class="reveal-section space-y-5">
              <div class="flex items-end justify-between border-b border-bg-elevated pb-3 gap-4">
                <div>
                  <p class="caption-3 uppercase tracking-widest text-accent-gold">Güncel Akış</p>
                  <h2 class="heading-4 text-ink-primary mt-1">Çekilen Sinema Haberleri</h2>
                </div>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                ${featuredNews.map(n => renderNewsArticleCard(n)).join("")}
              </div>
            </section>
          `
      : ""
    }

      ${featuredMubi.length > 0
      ? `
            <section class="reveal-section space-y-5">
              <div class="flex items-end justify-between border-b border-bg-elevated pb-3 gap-4">
                <div>
                  <p class="caption-3 uppercase tracking-widest text-accent-gold">Küratör Seçkisi</p>
                  <h2 class="heading-4 text-ink-primary mt-1">MUBİ Editöryel Vitrini</h2>
                </div>
                <button type="button" data-nav="mubi" class="button-xsm text-accent-crimson hover:text-ink-primary transition-colors duration-300">
                  Tümünü gör →
                </button>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                ${featuredMubi.map(film => renderMubiCard(film)).join("")}
              </div>
            </section>
          `
      : ""
    }

      ${featuredFunds.length > 0
      ? `
            <section class="reveal-section space-y-5">
              <div class="flex items-end justify-between border-b border-bg-elevated pb-3 gap-4">
                <div>
                  <p class="caption-3 uppercase tracking-widest text-accent-gold">Sektörel Finansman</p>
                  <h2 class="heading-4 text-ink-primary mt-1">Film Destek Fonları</h2>
                </div>
                <button type="button" data-nav="funds" class="button-xsm text-accent-crimson hover:text-ink-primary transition-colors duration-300">
                  Tümünü incele →
                </button>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                ${featuredFunds.map(fund => renderFundCard(fund)).join("")}
              </div>
            </section>
          `
      : ""
    }

      ${featuredAnime.length > 0
      ? `
            <section class="reveal-section space-y-5">
              <div class="flex items-end justify-between border-b border-bg-elevated pb-3 gap-4">
                <div>
                  <p class="caption-3 uppercase tracking-widest text-accent-gold">Anime</p>
                  <h2 class="heading-4 text-ink-primary mt-1">Anime Sineması</h2>
                </div>
                <button type="button" data-nav="anime" class="button-xsm text-accent-crimson hover:text-ink-primary transition-colors duration-300">
                  Tümüne git →
                </button>
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                ${featuredAnime.map(film => renderAnimeCard(film)).join("")}
              </div>
            </section>
          `
      : ""
    }
    </div>
  `;
}

/* ==================== VIEW 2: MUBİ FİLM ÖNERİLERİ ==================== */

export function renderMubiView(state) {
  const allMubi = CinemagDB.data.articles.filter(
    a => a.type === "mubi" || a.category === "MUBİ Film Önerileri"
  );

  // Deduplicate visually for the "Tümü" overview so shared films appear once
  const uniqueAllMubi = [];
  const seenOverviewKeys = new Set();
  for (const item of allMubi) {
    const key = String(item.sourceUrl || item.title || item.id).trim().toLowerCase();
    if (key && seenOverviewKeys.has(key)) continue;
    if (key) seenOverviewKeys.add(key);
    uniqueAllMubi.push(item);
  }

  const categoryCounts = new Map();
  let notebookCount = 0;
  for (const item of allMubi) {
    const cat = String(item.subCategory || "MUBİ Notebook").trim();
    if (item.type === "news" || cat === "MUBİ Notebook") {
      notebookCount++;
      continue;
    }
    categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);
  }

  const extraCategories = Array.from(categoryCounts.keys()).filter(cat => !MUBI_CATEGORIES.includes(cat));
  const orderedCategories = [...MUBI_CATEGORIES, ...extraCategories];
  if (notebookCount > 0 && !orderedCategories.includes("MUBİ Notebook")) {
    orderedCategories.push("MUBİ Notebook");
  }

  const activeCategory =
    state.mubiCategory === "Tümü" || orderedCategories.includes(state.mubiCategory)
      ? state.mubiCategory
      : "Tümü";

  const q = state.mubiSearch.trim().toLowerCase();

  const sourcePool =
    activeCategory === "Tümü"
      ? uniqueAllMubi
      : allMubi.filter(f => String(f.subCategory || "MUBİ Notebook").trim() === activeCategory);

  const filtered = sourcePool.filter(f => {
    const matchSearch =
      !q ||
      [f.title, f.originalTitle, f.director, f.country, f.genres, f.subCategory, f.synopsis, f.summary, f.content, f.categoryConnection]
        .join(" ")
        .toLowerCase()
        .includes(q);
    return matchSearch;
  });

  const isLoadingActiveCat =
    activeCategory !== "Tümü" && state.mubiLoadingCategory === activeCategory;
  const canFetchFromMubi =
    activeCategory !== "Tümü" && activeCategory !== "MUBİ Notebook" && MUBI_CATEGORIES.includes(activeCategory);

  return `
    <div class="space-y-6">
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-bg-elevated pb-5">
        <div>
          <p class="caption-3 uppercase tracking-widest text-accent-gold">${MUBI_CATEGORIES.length} Kategori · ${uniqueAllMubi.length} İçerik</p>
          <h1 class="heading-3 text-ink-primary mt-1">MUBİ Film Önerileri</h1>
        </div>
        <div class="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
          <select
            id="mubi-category-select"
            aria-label="MUBİ kategorisi seç"
            class="min-h-[44px] bg-bg-surface border border-bg-elevated focus:border-accent-gold rounded-lg px-3 py-2 body-6 text-ink-primary focus:outline-none sm:w-72"
          >
            <option value="Tümü" ${activeCategory === "Tümü" ? "selected" : ""}>Tüm Kategoriler (${MUBI_CATEGORIES.length} Kategori · ${uniqueAllMubi.length} İçerik)</option>
            ${orderedCategories.map((cat, idx) => {
              const count = cat === "MUBİ Notebook" ? notebookCount : (categoryCounts.get(cat) || 0);
              const labelPrefix = cat === "MUBİ Notebook" ? "" : `${idx + 1}. `;
              const countSuffix = count > 0 ? ` (${count})` : "";
              return `<option value="${escapeHtml(cat)}" ${activeCategory === cat ? "selected" : ""}>${labelPrefix}${escapeHtml(cat)}${countSuffix}</option>`;
            }).join("")}
          </select>
          <input
            id="mubi-search-input"
            type="text"
            value="${escapeHtml(state.mubiSearch)}"
            placeholder="Film, yönetmen veya tür filtrele..."
            class="min-h-[44px] bg-bg-surface border border-bg-elevated focus:border-accent-gold rounded-lg px-3 py-2 body-6 text-ink-primary placeholder-ink-secondary focus:outline-none sm:w-56"
          />
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          id="mubi-cat-scroll-left"
          data-mubi-scroll="-360"
          aria-label="Kategorileri sola kaydır"
          class="shrink-0 w-9 h-9 rounded-full bg-bg-base border border-bg-elevated hover:border-accent-crimson text-ink-primary flex items-center justify-center shadow-sm transition-all duration-200"
        >
          ‹
        </button>
        <div
          id="mubi-cat-bar"
          class="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto py-1 scroll-smooth no-scrollbar select-none cursor-grab active:cursor-grabbing"
        >
          <button
            type="button"
            data-mubi-cat="Tümü"
            ${activeCategory === "Tümü" ? 'data-mubi-active="true"' : ""}
            class="shrink-0 px-3 py-2 rounded-full caption-3 border transition-colors duration-300 ${activeCategory === "Tümü"
        ? "bg-accent-crimson border-accent-crimson text-white"
        : "bg-bg-base border-bg-elevated text-ink-secondary hover:text-ink-primary"
      }"
          >
            Tümü (${uniqueAllMubi.length})
          </button>
          ${orderedCategories.map((cat, idx) => {
            const count = cat === "MUBİ Notebook" ? notebookCount : (categoryCounts.get(cat) || 0);
            const labelPrefix = cat === "MUBİ Notebook" ? "" : `${idx + 1}. `;
            const countSuffix = count > 0 ? ` (${count})` : "";
            return `
            <button
              type="button"
              data-mubi-cat="${escapeHtml(cat)}"
              ${activeCategory === cat ? 'data-mubi-active="true"' : ""}
              class="shrink-0 px-3 py-2 rounded-full caption-3 border transition-colors duration-300 ${activeCategory === cat
            ? "bg-accent-crimson border-accent-crimson text-white"
            : "bg-bg-base border-bg-elevated text-ink-secondary hover:text-ink-primary"
          }"
            >
              ${labelPrefix}${escapeHtml(cat)}${countSuffix}
            </button>
          `;
          }).join("")}
        </div>
        <button
          type="button"
          id="mubi-cat-scroll-right"
          data-mubi-scroll="360"
          aria-label="Kategorileri sağa kaydır"
          class="shrink-0 w-9 h-9 rounded-full bg-bg-base border border-bg-elevated hover:border-accent-crimson text-ink-primary flex items-center justify-center shadow-sm transition-all duration-200"
        >
          ›
        </button>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 caption-4 text-ink-secondary">
        <span>
          Gösterilen: <strong class="font-mono text-ink-primary">${filtered.length}</strong> / ${activeCategory === "Tümü" ? uniqueAllMubi.length : sourcePool.length}
        </span>
        <div class="flex items-center gap-3">
          ${canFetchFromMubi
            ? `<button
                type="button"
                data-fetch-mubi-cat="${escapeHtml(activeCategory)}"
                ${isLoadingActiveCat ? "disabled" : ""}
                class="px-3 py-1.5 rounded-lg bg-bg-base border border-bg-elevated hover:border-accent-gold caption-4 text-ink-primary transition-colors duration-200 disabled:opacity-60"
              >
                ${isLoadingActiveCat ? "MUBİ'den çekiliyor..." : "MUBİ'den Güncelle"}
              </button>`
            : ""
          }
          ${activeCategory !== "Tümü" || state.mubiSearch
            ? `<button type="button" data-clear-mubi class="text-accent-crimson hover:underline">Filtreleri temizle</button>`
            : ""
          }
        </div>
      </div>

      ${(() => {
        if (isLoadingActiveCat && filtered.length === 0) {
          return `<div class="p-10 rounded-2xl bg-bg-base border border-bg-elevated text-center space-y-2">
              <p class="body-5 text-ink-primary font-medium">"${escapeHtml(activeCategory)}" kategorisi MUBİ Türkiye'den çekiliyor...</p>
              <p class="caption-4 text-ink-secondary">Bu filtreye ait güncel MUBİ filmleri getiriliyor.</p>
            </div>`;
        }
        const paged = paginateList(filtered, state, "mubi");
        if (filtered.length === 0) {
          return `<div class="p-10 rounded-2xl bg-bg-base border border-bg-elevated text-center space-y-4">
              <p class="body-6 text-ink-secondary">Seçili kriterlere uygun film bulunamadı.</p>
              ${canFetchFromMubi
                ? `<button type="button" data-fetch-mubi-cat="${escapeHtml(activeCategory)}" class="btn-primary">
                    "${escapeHtml(activeCategory)}" Filmlerini MUBİ'den Çek
                  </button>`
                : ""
              }
            </div>`;
        }
        return `<div class="grid grid-cols-1 md:grid-cols-2 gap-5">
              ${paged.items.map(item => (item.type === "mubi" ? renderMubiCard(item) : renderNewsArticleCard(item))).join("")}
            </div>
            ${renderPaginationControls(paged, "mubi")}`;
      })()}
    </div>
  `;
}

/* ==================== VIEWS 3 & 4: FESTİVALLER ==================== */

export function renderFestivalView(categoryName, state) {
  const isIntl = categoryName === "Uluslararası Festivaller";
  const activeFilter = isIntl ? state.intlFestivalFilter : state.trFestivalFilter;
  const filterKey = isIntl ? "intlFestivalFilter" : "trFestivalFilter";

  const festivals = CinemagDB.data.articles.filter(
    a => a.type === "festival" && a.category === categoryName
  );
  const syncedNews = CinemagDB.data.articles.filter(
    a => a.type === "news" && a.category === categoryName
  );

  const visibleFestivals =
    activeFilter === "Tümü" ? festivals : festivals.filter(f => f.title === activeFilter);
  const visibleNews =
    activeFilter === "Tümü"
      ? syncedNews
      : syncedNews.filter(n => n.source === activeFilter || n.subCategory === activeFilter);

  return `
    <div class="space-y-8">
      <div class="border-b border-bg-elevated pb-5">
        <p class="caption-3 uppercase tracking-widest text-accent-gold">
          ${festivals.length} Kurum · ${syncedNews.length} Haber
        </p>
        <h1 class="heading-3 text-ink-primary mt-1">${escapeHtml(categoryName)}</h1>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-festival-filter="${filterKey}"
          data-festival-val="Tümü"
          class="px-3 py-2 rounded-full caption-3 border transition-colors duration-300 ${activeFilter === "Tümü"
      ? "bg-accent-crimson border-accent-crimson text-white"
      : "bg-bg-base border-bg-elevated text-ink-secondary hover:text-ink-primary"
    }"
        >
          Tümü (${festivals.length})
        </button>
        ${festivals
      .map(
        f => `
          <button
            type="button"
            data-festival-filter="${filterKey}"
            data-festival-val="${escapeHtml(f.title)}"
            class="px-3 py-2 rounded-full caption-3 border transition-colors duration-300 ${activeFilter === f.title
            ? "bg-accent-crimson border-accent-crimson text-white"
            : "bg-bg-base border-bg-elevated text-ink-secondary hover:text-ink-primary"
          }"
          >
            ${escapeHtml(f.title)}
          </button>
        `
      )
      .join("")}
      </div>

      ${(() => {
        const newsPageKey = isIntl ? "intl-news" : "tr-news";
        const pagedNews = paginateList(visibleNews, state, newsPageKey, ITEMS_PER_PAGE_GRID_3);
        if (visibleNews.length === 0) {
          return `
            <div class="p-4 rounded-xl bg-bg-base border border-bg-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p class="caption-4 text-ink-secondary">Senkronize festival haberi bulunmuyor.</p>
              <button type="button" data-trigger-refresh class="btn-primary shrink-0">
                YENİLE
              </button>
            </div>
          `;
        }
        return `
            <div class="space-y-4">
              <h2 class="heading-5 text-ink-primary">Senkronize Festival Haberleri (${visibleNews.length})</h2>
              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                ${pagedNews.items.map(n => renderNewsArticleCard(n)).join("")}
              </div>
              ${renderPaginationControls(pagedNews, newsPageKey)}
            </div>
          `;
      })()}

      ${(() => {
        const festPageKey = isIntl ? "intl-festivals" : "tr-festivals";
        const pagedFest = paginateList(visibleFestivals, state, festPageKey, ITEMS_PER_PAGE_GRID_3);
        return `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        ${pagedFest.items
      .map(
        f => `
          <article class="rounded-xl bg-bg-base border border-bg-elevated hover:border-accent-gold transition-all duration-300 ease-editorial p-5 flex flex-col justify-between gap-4">
            <div class="space-y-3">
              <div class="flex items-start gap-3">
                <div class="w-12 h-12 rounded-xl bg-bg-warm border border-accent-gold flex items-center justify-center font-mono title-3 text-accent-gold shrink-0">
                  ${escapeHtml(f.monogram)}
                </div>
                <div class="flex-1 min-w-0">
                  <span class="caption-5 uppercase tracking-wider text-ink-secondary">${escapeHtml(f.city)}, ${escapeHtml(f.country)} · Kuruluş ${escapeHtml(f.founded)}</span>
                  <h3 class="heading-6 text-ink-primary mt-0.5">${escapeHtml(f.title)}</h3>
                </div>
              </div>
              <p class="body-6 text-ink-secondary">${escapeHtml(f.summary)}</p>
            </div>

            <div class="pt-3 border-t border-bg-elevated flex items-center justify-between gap-2">
              <a
                href="${escapeHtml(f.sourceUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 caption-4 text-ink-primary hover:text-accent-gold underline underline-offset-4 truncate"
              >
                <span>${escapeHtml(f.sourceUrl.replace(/^https?:\/\/(www\.)?/, ""))}</span>
                ${iconArrowUpRight()}
              </a>
              <button
                type="button"
                data-open-article="${escapeHtml(f.id)}"
                class="button-xsm text-accent-crimson hover:text-ink-primary shrink-0 transition-colors duration-300"
              >
                Kurum dosyası →
              </button>
            </div>
          </article>
        `
      )
      .join("")}
      </div>
      ${renderPaginationControls(pagedFest, festPageKey)}
        `;
      })()}
    </div>
  `;
}

/* ==================== VIEW 5: FİLM DESTEK FONLARI ==================== */

export function renderFundsView(state) {
  const allFunds = CinemagDB.data.articles.filter(a => a.type === "fund");
  const syncedFundNews = CinemagDB.data.articles.filter(
    a => a.type === "news" && a.category === "Film Destek Fonları"
  );
  const q = state.fundSearch.trim().toLowerCase();

  const filtered = allFunds.filter(f => {
    const matchScope = state.fundScope === "Tümü" || f.subCategory === state.fundScope;
    const matchQ =
      !q || [f.title, f.institution, f.purpose, f.projectTypes].join(" ").toLowerCase().includes(q);
    return matchScope && matchQ;
  });
  const filteredNews = syncedFundNews.filter(
    n => !q || [n.title, n.summary, n.source].join(" ").toLowerCase().includes(q)
  );

  const intlCount = allFunds.filter(f => f.scope === "Uluslararası").length;
  const trCount = allFunds.filter(f => f.scope === "Ulusal").length;

  return `
    <div class="space-y-6">
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-bg-elevated pb-5">
        <div>
          <p class="caption-3 uppercase tracking-widest text-accent-gold">${allFunds.length} Program</p>
          <h1 class="heading-3 text-ink-primary mt-1">Film Destek Fonları</h1>
        </div>
        <input
          id="fund-search-input"
          type="text"
          value="${escapeHtml(state.fundSearch)}"
          placeholder="Fon veya kurum ara..."
          class="min-h-[44px] bg-bg-surface border border-bg-elevated focus:border-accent-gold rounded-lg px-3 py-2 body-6 text-ink-primary placeholder-ink-secondary focus:outline-none w-full lg:w-64"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        ${[
      { val: "Tümü", label: `Tüm Fonlar (${allFunds.length})` },
      { val: "Uluslararası Fonlar", label: `Uluslararası Fonlar (${intlCount})` },
      { val: "Ulusal Destekler", label: `Ulusal Destekler (${trCount})` }
    ]
      .map(
        opt => `
          <button
            type="button"
            data-fund-scope="${escapeHtml(opt.val)}"
            class="px-3 py-2 rounded-full caption-3 border transition-colors duration-300 ${state.fundScope === opt.val
            ? "bg-accent-crimson border-accent-crimson text-white"
            : "bg-bg-base border-bg-elevated text-ink-secondary hover:text-ink-primary"
          }"
          >
            ${opt.label}
          </button>
        `
      )
      .join("")}
      </div>

      ${(() => {
        if (filteredNews.length === 0) return "";
        const pagedFundNews = paginateList(filteredNews, state, "funds-news");
        return `<div class="grid grid-cols-1 md:grid-cols-2 gap-5">
              ${pagedFundNews.items.map(n => renderNewsArticleCard(n)).join("")}
            </div>
            ${renderPaginationControls(pagedFundNews, "funds-news")}`;
      })()}

      ${(() => {
        if (filtered.length === 0 && filteredNews.length === 0) {
          return `<div class="p-10 rounded-2xl bg-bg-base border border-bg-elevated text-center body-6 text-ink-secondary">
              Henüz kayıtlı film destek fonu bulunmuyor.
            </div>`;
        }
        if (filtered.length === 0) return "";
        const pagedFunds = paginateList(filtered, state, "funds");
        return `<div class="grid grid-cols-1 md:grid-cols-2 gap-5">
              ${pagedFunds.items.map(fund => renderFundCard(fund)).join("")}
            </div>
            ${renderPaginationControls(pagedFunds, "funds")}`;
      })()}
    </div>
  `;
}

/* ==================== VIEW 6: ANİME SİNEMASI ==================== */

export function renderAnimeView(state) {
  const allAnime = CinemagDB.data.articles
    .filter(a => a.type === "anime" || a.category === "Anime Sineması")
    .sort((a, b) => (a.rank || 99) - (b.rank || 99));
  const q = state.animeSearch.trim().toLowerCase();
  const filtered = allAnime.filter(
    a =>
      !q ||
      [a.title, a.originalTitle, a.director, a.synopsis, a.summary]
        .join(" ")
        .toLowerCase()
        .includes(q)
  );

  return `
    <div class="space-y-6">
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-bg-elevated pb-5">
        <div>
          <p class="caption-3 uppercase tracking-widest text-accent-gold">${allAnime.length} Film</p>
          <h1 class="heading-3 text-ink-primary mt-1">Anime Sineması</h1>
        </div>
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <input
            id="anime-search-input"
            type="text"
            value="${escapeHtml(state.animeSearch)}"
            placeholder="Anime veya yönetmen ara..."
            class="min-h-[44px] bg-bg-surface border border-bg-elevated focus:border-accent-gold rounded-lg px-3 py-2 body-6 text-ink-primary placeholder-ink-secondary focus:outline-none sm:w-56"
          />
          <a
            href="https://editorial.rottentomatoes.com/guide/best-anime-movies/"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-ghost whitespace-nowrap"
          >
            <span>Rotten Tomatoes Kaynağı</span>
            ${iconArrowUpRight()}
          </a>
        </div>
      </div>

      ${(() => {
        if (filtered.length === 0) {
          return `<div class="p-10 rounded-2xl bg-bg-base border border-bg-elevated text-center body-6 text-ink-secondary">
              Henüz çekilmiş anime içeriği yok.
            </div>`;
        }
        const pagedAnime = paginateList(filtered, state, "anime");
        return `<div class="grid grid-cols-1 md:grid-cols-2 gap-5">
              ${pagedAnime.items.map(item => (item.type === "anime" ? renderAnimeCard(item) : renderNewsArticleCard(item))).join("")}
            </div>
            ${renderPaginationControls(pagedAnime, "anime")}`;
      })()}
    </div>
  `;
}

/* ==================== VIEWS 7 & 8: HABER AKIŞLARI ==================== */

export function renderNewsFeedView(categoryName, sourceUrl, sourceLabel, state) {
  const isRT = categoryName === "Rotten Tomatoes Haberleri";
  const searchKey = isRT ? "rtSearch" : "fhSearch";
  const q = (state[searchKey] || "").trim().toLowerCase();

  const articles = CinemagDB.data.articles.filter(
    a => a.type === "news" && a.category === categoryName
  );
  const filtered = articles.filter(
    a => !q || [a.title, a.originalTitle, a.summary, a.source].join(" ").toLowerCase().includes(q)
  );
  const lastSync = formatDateTR(CinemagDB.data.settings.lastSyncAt);

  return `
    <div class="space-y-6">
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-bg-elevated pb-5">
        <div>
          <p class="caption-3 uppercase tracking-widest text-accent-gold">Haber Akışı</p>
          <h1 class="heading-3 text-ink-primary mt-1">${escapeHtml(categoryName)}</h1>
        </div>
        <input
          data-news-search="${searchKey}"
          type="text"
          value="${escapeHtml(state[searchKey])}"
          placeholder="Haber başlığı ara..."
          class="min-h-[44px] bg-bg-surface border border-bg-elevated focus:border-accent-gold rounded-lg px-3 py-2 body-6 text-ink-primary placeholder-ink-secondary focus:outline-none w-full lg:w-64"
        />
      </div>

      <div class="rounded-xl bg-bg-base border border-bg-elevated p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full ${articles.length > 0 ? "bg-accent-emerald" : "bg-accent-gold"}"></span>
            <span class="title-4 text-ink-primary">${escapeHtml(sourceLabel)}</span>
            <a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 caption-4 text-accent-gold hover:underline">
              <span>${escapeHtml(sourceUrl.replace(/^https?:\/\/(www\.)?/, ""))}</span>
              ${iconArrowUpRight()}
            </a>
          </div>
          <p class="caption-4 text-ink-secondary">
            Son kontrol tarihi: <strong class="text-ink-primary">${escapeHtml(lastSync)}</strong> · Kayıtlı haber sayısı: <strong class="font-mono text-ink-primary">${articles.length}</strong>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" data-trigger-refresh class="btn-primary">
            YENİLE ile kaynağı kontrol et
          </button>
          <button type="button" data-nav="about" class="btn-secondary">
            API Ayarları
          </button>
        </div>
      </div>

      ${(() => {
        if (filtered.length === 0) {
          return `<div class="rounded-2xl bg-bg-base border border-bg-elevated p-8 text-center space-y-4">
              <h2 class="heading-5 text-ink-primary">Henüz senkronize haber yok</h2>
              <div class="flex flex-wrap items-center justify-center gap-3">
                <a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer" class="btn-ghost">
                  <span>Kaynağı aç</span>
                  ${iconArrowUpRight()}
                </a>
                <button type="button" data-trigger-refresh class="btn-primary">
                  YENİLE
                </button>
              </div>
            </div>`;
        }
        const feedPageKey = isRT ? "rt-news" : "fh-news";
        const pagedFeed = paginateList(filtered, state, feedPageKey, ITEMS_PER_PAGE_GRID_3);
        return `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              ${pagedFeed.items.map(a => renderNewsArticleCard(a)).join("")}
            </div>
            ${renderPaginationControls(pagedFeed, feedPageKey)}`;
      })()}
    </div>
  `;
}

/* ==================== VIEW 9: ARŞİV ==================== */

export function renderArchiveView(state) {
  const records = CinemagDB.data.archive_records;
  const restoreLogs = CinemagDB.data.restore_logs;
  const syncLogs = CinemagDB.data.sync_logs;

  const uniqueCategories = Array.from(new Set(records.map(r => r.category)));
  const q = state.archiveSearch.trim().toLowerCase();

  let filtered = records.filter(rec => {
    const matchCat = state.archiveCategory === "Tümü" || rec.category === state.archiveCategory;
    const matchQ =
      !q ||
      [rec.title, rec.archiveId, rec.source, rec.category, rec.subCategory]
        .join(" ")
        .toLowerCase()
        .includes(q);
    return matchCat && matchQ;
  });

  filtered = filtered.slice().sort((a, b) => {
    if (state.archiveSort === "archived-asc") {
      return new Date(a.archivedAt) - new Date(b.archivedAt);
    }
    if (state.archiveSort === "publish-desc") {
      return String(b.publishDate).localeCompare(String(a.publishDate), "tr");
    }
    return new Date(b.archivedAt) - new Date(a.archivedAt);
  });

  return `
    <div class="space-y-6">
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-bg-elevated pb-5">
        <div>
          <p class="caption-3 uppercase tracking-widest text-accent-gold">Arşivlenen İçerikler</p>
          <h1 class="heading-3 text-ink-primary mt-1">Arşiv</h1>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="p-4 rounded-xl bg-bg-base border border-bg-elevated">
          <p class="caption-4 text-ink-secondary uppercase tracking-wider">Toplam arşiv kaydı</p>
          <p class="font-mono heading-4 text-ink-primary mt-1">${records.length}</p>
        </div>
        <div class="p-4 rounded-xl bg-bg-base border border-bg-elevated">
          <p class="caption-4 text-ink-secondary uppercase tracking-wider">GERİ AL işlem sayısı</p>
          <p class="font-mono heading-4 text-accent-emerald mt-1">${restoreLogs.length}</p>
        </div>
        <div class="p-4 rounded-xl bg-bg-base border border-bg-elevated">
          <p class="caption-4 text-ink-secondary uppercase tracking-wider">Senkronizasyon oturumu</p>
          <p class="font-mono heading-4 text-accent-gold mt-1">${syncLogs.length}</p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 border-b border-bg-elevated pb-3">
        <button
          type="button"
          data-archive-subtab="records"
          class="px-4 py-2 rounded-lg button-xsm border transition-colors duration-300 ${state.archiveSubTab === "records"
      ? "bg-accent-crimson border-accent-crimson text-white"
      : "bg-bg-base border-bg-elevated text-ink-secondary hover:text-ink-primary"
    }"
        >
          Arşiv Kayıtları (${records.length})
        </button>
        <button
          type="button"
          data-archive-subtab="logs"
          class="px-4 py-2 rounded-lg button-xsm border transition-colors duration-300 ${state.archiveSubTab === "logs"
      ? "bg-accent-crimson border-accent-crimson text-white"
      : "bg-bg-base border-bg-elevated text-ink-secondary hover:text-ink-primary"
    }"
        >
          Geri Alma ve Senkronizasyon Günlüğü (${restoreLogs.length + syncLogs.length})
        </button>
      </div>

      ${state.archiveSubTab === "records"
      ? `
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                id="archive-search-input"
                type="text"
                value="${escapeHtml(state.archiveSearch)}"
                placeholder="Başlık, kaynak veya Arşiv ID ara..."
                class="min-h-[44px] bg-bg-surface border border-bg-elevated focus:border-accent-gold rounded-lg px-3 py-2 body-6 text-ink-primary placeholder-ink-secondary focus:outline-none"
              />
              <select
                id="archive-category-select"
                aria-label="Arşiv kategorisi"
                class="min-h-[44px] bg-bg-surface border border-bg-elevated focus:border-accent-gold rounded-lg px-3 py-2 body-6 text-ink-primary focus:outline-none"
              >
                <option value="Tümü" ${state.archiveCategory === "Tümü" ? "selected" : ""}>Tüm Kategoriler</option>
                ${uniqueCategories
        .map(
          cat => `
                  <option value="${escapeHtml(cat)}" ${state.archiveCategory === cat ? "selected" : ""}>${escapeHtml(cat)}</option>
                `
        )
        .join("")}
              </select>
              <select
                id="archive-sort-select"
                aria-label="Arşiv sıralaması"
                class="min-h-[44px] bg-bg-surface border border-bg-elevated focus:border-accent-gold rounded-lg px-3 py-2 body-6 text-ink-primary focus:outline-none"
              >
                <option value="archived-desc" ${state.archiveSort === "archived-desc" ? "selected" : ""}>Arşivlenme Tarihi (En Yeni)</option>
                <option value="archived-asc" ${state.archiveSort === "archived-asc" ? "selected" : ""}>Arşivlenme Tarihi (En Eski)</option>
                <option value="publish-desc" ${state.archiveSort === "publish-desc" ? "selected" : ""}>Yayın Bilgisine Göre</option>
              </select>
            </div>

            ${records.length === 0
        ? `<div class="rounded-2xl bg-bg-base border border-bg-elevated p-10 text-center space-y-3">
                    <h2 class="heading-5 text-ink-primary">Arşivde henüz kayıt yok</h2>
                    <p class="body-6 text-ink-secondary max-w-md mx-auto">
                      Herhangi bir içeriğin detay penceresinden Arşive At butonuna tıkladığınızda kayıt burada listelenir.
                    </p>
                  </div>`
        : filtered.length === 0
          ? `<div class="p-8 rounded-xl bg-bg-base border border-bg-elevated text-center body-6 text-ink-secondary">
                    Arama veya kategori filtresiyle eşleşen arşiv kaydı bulunamadı.
                  </div>`
          : (() => {
            const pagedArchive = paginateList(filtered, state, "archive");
            return `<div class="space-y-3">
                    ${pagedArchive.items
            .map(
              rec => `
                      <div class="p-4 rounded-xl bg-bg-base border border-bg-elevated hover:border-accent-gold transition-colors duration-300 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div class="space-y-2 min-w-0">
                          <div class="flex flex-wrap items-center gap-2 caption-5">
                            <span class="font-mono px-2 py-0.5 rounded bg-bg-surface border border-bg-elevated text-accent-gold">${escapeHtml(rec.archiveId)}</span>
                            <span class="font-mono px-2 py-0.5 rounded bg-bg-warm border border-accent-crimson text-ink-primary">${escapeHtml(rec.version)}</span>
                            <span class="px-2 py-0.5 rounded bg-bg-surface text-ink-primary">${escapeHtml(rec.category)}</span>
                            ${rec.restoredCount > 0
                  ? `<span class="px-2 py-0.5 rounded bg-bg-surface border border-accent-emerald text-accent-emerald">Geri alındı (${rec.restoredCount}x)</span>`
                  : ""
                }
                          </div>
                          <h3 class="title-2 text-ink-primary truncate">${escapeHtml(rec.title)}</h3>
                          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 caption-4 text-ink-secondary">
                            <span>Kaynak: <strong class="text-ink-primary">${escapeHtml(rec.source)}</strong></span>
                            <span>Yayın: ${escapeHtml(rec.publishDate)}</span>
                            <span>Arşivlenme: <strong class="text-accent-gold">${formatDateTR(rec.archivedAt)}</strong></span>
                          </div>
                        </div>

                        <div class="flex flex-wrap items-center gap-2 shrink-0">
                          <button type="button" data-open-archive="${escapeHtml(rec.archiveId)}" class="btn-secondary">
                            Detay
                          </button>
                          <button type="button" data-restore-archive="${escapeHtml(rec.archiveId)}" class="inline-flex items-center justify-center py-2 px-3 min-h-[44px] rounded-lg bg-accent-emerald text-white button-sm hover:opacity-90 active:scale-[0.98] transition-all duration-300">
                            GERİ AL
                          </button>
                          <button type="button" data-delete-archive="${escapeHtml(rec.archiveId)}" class="btn-secondary text-accent-crimson" title="Arşiv kaydını kalıcı olarak sil">
                            Sil
                          </button>
                        </div>
                      </div>
                    `
            )
            .join("")}
                  </div>
                  ${renderPaginationControls(pagedArchive, "archive")}`;
          })()
      }
          `
      : `
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div class="rounded-xl bg-bg-base border border-bg-elevated p-5 space-y-3">
                <h2 class="heading-6 text-ink-primary">GERİ AL İşlem Geçmişi (${restoreLogs.length})</h2>
                ${restoreLogs.length === 0
        ? `<p class="body-6 text-ink-secondary">Henüz geri alma işlemi yapılmadı.</p>`
        : `<div class="space-y-2 max-h-96 overflow-y-auto pr-1">
                        ${restoreLogs
          .map(
            l => `
                          <div class="p-3 rounded-lg bg-bg-surface border border-bg-elevated space-y-1">
                            <div class="flex items-center justify-between caption-5">
                              <span class="font-mono text-accent-emerald">${escapeHtml(l.archiveId)}</span>
                              <span class="text-ink-secondary">${formatDateTR(l.restoredAt)}</span>
                            </div>
                            <p class="title-4 text-ink-primary">${escapeHtml(l.title)}</p>
                            <p class="caption-5 text-ink-secondary">Hedef Kategori: ${escapeHtml(l.category)}</p>
                          </div>
                        `
          )
          .join("")}
                      </div>`
      }
              </div>

              <div class="rounded-xl bg-bg-base border border-bg-elevated p-5 space-y-3">
                <h2 class="heading-6 text-ink-primary">YENİLE Senkronizasyon Kayıtları (${syncLogs.length})</h2>
                ${syncLogs.length === 0
        ? `<p class="body-6 text-ink-secondary">Henüz manuel senkronizasyon kaydı yok.</p>`
        : `<div class="space-y-2 max-h-96 overflow-y-auto pr-1">
                        ${syncLogs
          .map(
            s => `
                          <div class="p-3 rounded-lg bg-bg-surface border border-bg-elevated space-y-1">
                            <div class="flex items-center justify-between caption-5">
                              <span class="font-mono text-accent-gold">${escapeHtml(s.syncId)}</span>
                              <span class="text-ink-secondary">${formatDateTR(s.timestamp)}</span>
                            </div>
                            <p class="caption-4 text-ink-primary">Arşivlenen: <strong class="font-mono">${s.archivedCount}</strong> · Yeni: <strong class="font-mono">${s.newlyAddedCount}</strong> · Başarılı: <strong class="font-mono">${s.succeededCount}</strong> · Erişilemeyen: <strong class="font-mono text-accent-crimson">${s.failedCount}</strong></p>
                            <p class="caption-5 text-ink-secondary">${escapeHtml(s.note)}</p>
                          </div>
                        `
          )
          .join("")}
                      </div>`
      }
              </div>
            </div>
          `
    }
    </div>
  `;
}

/* ==================== VIEW 10: HAKKINDA & API AYARLARI ==================== */

export function renderAboutView(state) {
  const db = CinemagDB.data;
  const storageLabels = {
    "netlify-blobs+firebase": "Netlify Blobs + Firebase Yedek",
    "netlify-blobs": "Netlify Blobs (.data/cinemag.json)",
    "firebase-rtdb": "Firebase Realtime DB (Yedek)",
    "local-sqlite+firebase": "Yerel SQLite + JSON + Firebase",
    "local-sqlite": "Yerel SQLite + .data/cinemag.json",
    "local-json": "Yerel JSON (.data/cinemag.json)"
  };
  const storageBadge = storageLabels[CinemagDB.storageType] || "Yerel Önbellek";

  return `
    <div class="space-y-8 max-w-5xl mx-auto">
      <div class="border-b border-bg-elevated pb-5">
        <h1 class="heading-3 text-ink-primary">Ayarlar</h1>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div class="p-6 rounded-2xl bg-bg-base border border-bg-elevated space-y-4">
          <h2 class="heading-6 text-ink-primary">Kaynak Bağlantısı</h2>
          <div class="space-y-2">
            <label for="backend-url-input" class="title-4 text-ink-primary block">Sunucu Adresi</label>
            <input
              id="backend-url-input"
              type="text"
              value="${escapeHtml(db.settings.backendUrl)}"
              placeholder="/api/refresh"
              class="w-full min-h-[44px] bg-bg-surface border border-bg-elevated focus:border-accent-crimson rounded-lg px-3 py-2 font-mono caption-4 text-ink-primary focus:outline-none"
            />
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <button type="button" data-save-backend class="btn-primary">
              Kaydet
            </button>
            <button type="button" data-trigger-refresh class="btn-ghost">
              Test et
            </button>
          </div>
        </div>

        <div class="p-6 rounded-2xl bg-bg-base border border-bg-elevated space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="heading-6 text-ink-primary">Kayıt Özeti</h2>
              <span class="px-2.5 py-0.5 rounded-full bg-bg-surface border border-bg-elevated font-mono caption-5 text-accent-gold">${escapeHtml(storageBadge)}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" data-export-json class="btn-ghost">Yedek İndir</button>
              <label for="db-import-json-file" class="cursor-pointer btn-secondary">Yedek Yükle</label>
              <input id="db-import-json-file" type="file" accept="application/json,.json" class="hidden" />
              <button type="button" data-reset-db class="btn-secondary text-accent-crimson">Sıfırla</button>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="border-b border-bg-elevated caption-3 text-accent-gold uppercase">
                  <th class="py-2 px-3">Bölüm</th>
                  <th class="py-2 px-3">Kayıt</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-bg-elevated body-6">
                <tr>
                  <td class="py-2.5 px-3 text-ink-primary">Aktif İçerikler</td>
                  <td class="py-2.5 px-3 font-mono text-ink-primary">${db.articles.length}</td>
                </tr>
                <tr>
                  <td class="py-2.5 px-3 text-ink-primary">Arşiv Kayıtları</td>
                  <td class="py-2.5 px-3 font-mono text-ink-primary">${db.archive_records.length}</td>
                </tr>
                <tr>
                  <td class="py-2.5 px-3 text-ink-primary">Instagram Taslakları</td>
                  <td class="py-2.5 px-3 font-mono text-ink-primary">${(db.ig_drafts || []).length}</td>
                </tr>
                <tr>
                  <td class="py-2.5 px-3 text-ink-primary">Güncelleme Geçmişi</td>
                  <td class="py-2.5 px-3 font-mono text-ink-primary">${db.sync_logs.length}</td>
                </tr>
                <tr>
                  <td class="py-2.5 px-3 text-ink-primary">Geri Alma Geçmişi</td>
                  <td class="py-2.5 px-3 font-mono text-ink-primary">${db.restore_logs.length}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;
}

/* ==================== BRANDED 404 VIEW (.agents B10) ==================== */

export function renderNotFoundView() {
  return `
    <div class="py-16 text-center max-w-lg mx-auto space-y-5">
      <p class="font-mono heading-2 text-accent-gold">404</p>
      <h1 class="heading-4 text-ink-primary">Aradığınız sayfa arşivde bulunamadı</h1>
      <p class="body-6 text-ink-secondary">
        Ulaşmaya çalıştığınız bölüm taşınmış veya geçersiz olabilir. Ana sayfaya dönerek tüm koleksiyonlara erişebilirsiniz.
      </p>
      <div class="pt-2">
        <button type="button" data-nav="home" class="btn-primary">
          Ana sayfaya dön
        </button>
      </div>
    </div>
  `;
}
