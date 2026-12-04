import { escapeHtml, formatDateTR } from "../utils/helpers.js";
import { iconClose, iconDownload, iconSparkle } from "./icons.js";

const FORMAT_OPTIONS = [
  { id: "carousel", label: "Carousel (5)", meta: "4:5 · 5 Slayt" },
  { id: "post", label: "Tekil Post", meta: "4:5 · Kapak" },
  { id: "reels", label: "Reels / Story", meta: "9:16 · Dikey" }
];

const TONE_OPTIONS = [
  { id: "editorial", label: "Editöryel", meta: "Sinema dergisi" },
  { id: "minimal", label: "Minimalist", meta: "Sade afiş" },
  { id: "engaging", label: "Etkileşim", meta: "Topluluk & yorum" },
  { id: "bulletin", label: "Haber Bülteni", meta: "5N1K flaş" }
];

const TONE_VISUAL_THEMES = {
  editorial: {
    bg: "#131209",
    accent: "#C5A059",
    bar: "#B5243D",
    badgeBg: "rgba(19, 18, 9, 0.78)",
    badgeBorder: "#C5A059",
    badgeText: "#F4F1EA",
    scrimTop: "rgba(14, 13, 8, 0.42)",
    scrimMid: "rgba(14, 13, 8, 0.56)",
    scrimBot: "rgba(12, 11, 7, 0.94)",
    frame: true,
    topTag: "CINEMAG · EDİTÖRYEL"
  },
  minimal: {
    bg: "#101010",
    accent: "#E5E5E5",
    bar: "#F4F1EA",
    badgeBg: "rgba(16, 16, 16, 0.7)",
    badgeBorder: "rgba(255, 255, 255, 0.25)",
    badgeText: "#F4F1EA",
    scrimTop: "rgba(10, 10, 10, 0.28)",
    scrimMid: "rgba(10, 10, 10, 0.48)",
    scrimBot: "rgba(10, 10, 10, 0.92)",
    frame: false,
    topTag: "CINEMAG"
  },
  engaging: {
    bg: "#1A1210",
    accent: "#E07A5F",
    bar: "#B5243D",
    badgeBg: "rgba(181, 36, 61, 0.92)",
    badgeBorder: "#E07A5F",
    badgeText: "#FFFFFF",
    scrimTop: "rgba(24, 14, 12, 0.36)",
    scrimMid: "rgba(24, 14, 12, 0.54)",
    scrimBot: "rgba(18, 11, 10, 0.94)",
    frame: true,
    topTag: "CINEMAG · SİNEMA GÜNDEMİ"
  },
  bulletin: {
    bg: "#111317",
    accent: "#F4F1EA",
    bar: "#C81E3A",
    badgeBg: "#C81E3A",
    badgeBorder: "#C81E3A",
    badgeText: "#FFFFFF",
    scrimTop: "rgba(12, 14, 18, 0.48)",
    scrimMid: "rgba(12, 14, 18, 0.62)",
    scrimBot: "rgba(10, 12, 16, 0.96)",
    frame: false,
    topTag: "GÜNDEM · CINEMAG"
  }
};

export function renderInstagramModalShell(geminiConfigured) {
  return `
    <div id="ig-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-2 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="ig-modal-title">
      <div class="absolute inset-0 bg-bg-black/85 backdrop-blur-sm" data-close-ig></div>
      <div class="relative z-10 w-full max-w-6xl max-h-[92vh] bg-bg-base border border-bg-elevated rounded-2xl flex flex-col overflow-hidden">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 bg-bg-surface border-b border-bg-elevated gap-4">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-lg bg-bg-elevated border border-bg-muted flex items-center justify-center text-accent-gold">
              ${iconSparkle("w-5 h-5")}
            </div>
            <div>
              <h2 id="ig-modal-title" class="heading-6 text-ink-primary">CINEMAG Instagram Stüdyosu</h2>
              <p class="caption-5 text-ink-secondary">
                ${geminiConfigured ? "Gemini API (.env) aktif · Görselli 4:5 ve 9:16 PNG dışa aktarma" : "Gemini API anahtarı (.env) yapılandırılmalı"}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" data-ig-tab="create" class="ig-studio-tab px-3 py-1.5 rounded-lg caption-3 bg-accent-crimson text-white">
              Post Oluştur
            </button>
            <button type="button" data-ig-tab="drafts" id="ig-drafts-tab-btn" class="ig-studio-tab px-3 py-1.5 rounded-lg caption-3 bg-bg-elevated text-ink-secondary hover:text-ink-primary">
              Taslaklar (0)
            </button>
            <button type="button" data-close-ig class="p-2 rounded-lg bg-bg-elevated hover:bg-bg-muted text-ink-secondary hover:text-ink-primary transition-colors duration-300" aria-label="Stüdyoyu kapat">
              ${iconClose("w-5 h-5")}
            </button>
          </div>
        </div>

        <!-- Body -->
        <div id="ig-modal-body" class="p-6 overflow-y-auto flex-1"></div>
      </div>
    </div>
  `;
}

export function renderInstagramCreateView({
  sourceItem,
  format,
  tone,
  extraNote,
  images = [],
  selectedImage = "",
  isLoading,
  result,
  error
}) {
  const isCustom = !sourceItem;
  const uniqueImages = Array.from(new Set((images || []).filter(Boolean)));

  return `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- Left Column: Source, Images & Controls -->
      <div class="lg:col-span-5 space-y-4">
        <div class="p-4 rounded-xl bg-bg-surface border border-bg-elevated space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="caption-3 text-accent-gold uppercase tracking-wider">Kaynak İçerik</span>
            ${
              sourceItem
                ? `<button type="button" data-ig-clear-source class="caption-5 text-ink-secondary hover:text-ink-primary underline">Serbest metin gir</button>`
                : ""
            }
          </div>

          ${
            sourceItem
              ? `
                <div class="space-y-1.5">
                  <span class="inline-block px-2 py-0.5 rounded bg-bg-warm border border-accent-crimson caption-5 text-ink-primary">${escapeHtml(formatCoverSectionTitle(sourceItem.category))}</span>
                  <h3 class="title-2 text-ink-primary">${escapeHtml(sourceItem.title)}</h3>
                  ${sourceItem.originalTitle && sourceItem.originalTitle !== sourceItem.title ? `<p class="caption-5 text-ink-secondary">${escapeHtml(sourceItem.originalTitle)}</p>` : ""}
                  <p class="caption-4 text-ink-secondary line-clamp-3 pt-1">
                    ${escapeHtml(sourceItem.synopsis || sourceItem.summary || sourceItem.purpose || "")}
                  </p>
                </div>
              `
              : `
                <div class="space-y-2">
                  <input
                    id="ig-custom-title"
                    type="text"
                    placeholder="Haber veya film başlığı (İngilizce veya Türkçe)"
                    class="w-full min-h-[42px] px-3 py-2 rounded-lg bg-bg-base border border-bg-elevated focus:border-accent-gold caption-4 text-ink-primary placeholder-ink-secondary focus:outline-none"
                  />
                  <textarea
                    id="ig-custom-text"
                    rows="4"
                    placeholder="Yabancı veya Türkçe sinema haber metnini buraya yapıştırın; Gemini Türkçeye çevirip Instagram postuna dönüştürsün..."
                    class="w-full p-3 rounded-lg bg-bg-base border border-bg-elevated focus:border-accent-gold caption-4 text-ink-primary placeholder-ink-secondary focus:outline-none"
                  ></textarea>
                </div>
              `
          }
        </div>

        <!-- Kapak / Slayt Görseli Seçici (Önce İçerik Görselleri + Manuel Ekleme) -->
        <div class="p-4 rounded-xl bg-bg-surface border border-bg-elevated space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="caption-3 text-accent-gold uppercase tracking-wider">Kapak Görseli (${uniqueImages.length})</span>
            <div class="flex items-center gap-2">
              <label for="ig-manual-file" class="cursor-pointer px-2.5 py-1 rounded-lg bg-bg-base hover:bg-bg-warm border border-bg-elevated hover:border-accent-gold caption-5 text-ink-primary transition-colors">
                + Dosya Yükle
              </label>
              <input id="ig-manual-file" type="file" accept="image/*" class="hidden" />
              <button
                type="button"
                data-ig-select-image=""
                class="px-2 py-1 rounded-lg caption-5 border transition-colors ${
                  !selectedImage
                    ? "bg-accent-crimson border-accent-crimson text-white"
                    : "bg-bg-base border-bg-elevated text-ink-secondary hover:text-ink-primary"
                }"
              >
                Görselsiz
              </button>
            </div>
          </div>

          ${
            uniqueImages.length > 0
              ? `
                <div class="flex items-center gap-2 overflow-x-auto pb-1">
                  ${uniqueImages
                    .map(
                      (imgUrl, idx) => `
                    <button
                      type="button"
                      data-ig-select-image="${escapeHtml(imgUrl)}"
                      title="Görsel ${idx + 1}"
                      class="relative shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-all ${
                        selectedImage === imgUrl
                          ? "border-accent-gold ring-2 ring-accent-gold/40 scale-[1.03]"
                          : "border-bg-elevated opacity-75 hover:opacity-100"
                      }"
                    >
                      <img
                        src="${escapeHtml(imgUrl)}"
                        alt="Görsel ${idx + 1}"
                        referrerpolicy="no-referrer"
                        onerror="this.closest('button').style.display='none'"
                        class="w-full h-full object-cover"
                      />
                    </button>
                  `
                    )
                    .join("")}
                </div>
              `
              : `<p class="caption-5 text-ink-secondary">Bu içerikte görsel bulunamadı; aşağıdan bilgisayarınızdan yükleyebilir veya URL ekleyebilirsiniz.</p>`
          }

          <div class="flex items-center gap-2">
            <input
              id="ig-manual-url"
              type="url"
              placeholder="Manuel görsel URL yapıştır (https://...)"
              class="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-bg-base border border-bg-elevated focus:border-accent-gold caption-5 text-ink-primary placeholder-ink-secondary focus:outline-none"
            />
            <button type="button" data-ig-add-url class="px-3 py-1.5 min-h-[36px] rounded-lg bg-bg-base hover:bg-bg-warm border border-bg-elevated hover:border-accent-gold caption-5 font-semibold text-ink-primary transition-colors">
              Ekle
            </button>
          </div>
        </div>

        <!-- Format Selector -->
        <div class="space-y-2">
          <span class="caption-3 text-ink-secondary uppercase tracking-wider block">Format</span>
          <div class="grid grid-cols-3 gap-2">
            ${FORMAT_OPTIONS.map(
              f => `
              <button type="button" data-ig-format="${f.id}" class="py-2 px-2 rounded-lg border text-left transition-colors duration-300 ${
                format === f.id
                  ? "bg-accent-crimson border-accent-crimson text-white"
                  : "bg-bg-surface border-bg-elevated text-ink-secondary hover:text-ink-primary"
              }">
                <span class="block caption-3">${f.label}</span>
                <span class="block text-[10px] ${format === f.id ? "text-white/80" : "text-ink-secondary"}">${f.meta}</span>
              </button>
            `
            ).join("")}
          </div>
        </div>

        <!-- Tone Selector -->
        <div class="space-y-2">
          <span class="caption-3 text-ink-secondary uppercase tracking-wider block">Üslup</span>
          <div class="grid grid-cols-2 gap-2">
            ${TONE_OPTIONS.map(
              t => `
              <button type="button" data-ig-tone="${t.id}" class="py-2 px-3 rounded-lg border text-left transition-colors duration-300 ${
                tone === t.id
                  ? "bg-bg-elevated border-accent-gold text-accent-gold"
                  : "bg-bg-surface border-bg-elevated text-ink-secondary hover:text-ink-primary"
              }">
                <span class="block caption-3">${t.label}</span>
                <span class="block text-[10px] text-ink-secondary">${t.meta}</span>
              </button>
            `
            ).join("")}
          </div>
        </div>

        <!-- Extra Note -->
        <div class="space-y-2">
          <label for="ig-extra-note" class="caption-3 text-ink-secondary uppercase tracking-wider block">Editör Notu (İsteğe bağlı)</label>
          <input
            id="ig-extra-note"
            type="text"
            value="${escapeHtml(extraNote || "")}"
            placeholder="Örn: Altın Palmiye vurgusu öne çıksın"
            class="w-full min-h-[42px] px-3 py-2 rounded-lg bg-bg-surface border border-bg-elevated focus:border-accent-gold caption-4 text-ink-primary placeholder-ink-secondary focus:outline-none"
          />
        </div>

        <button
          id="btn-ig-generate"
          type="button"
          data-ig-generate
          ${isLoading ? "disabled" : ""}
          class="w-full min-h-[48px] btn-primary button-md disabled:opacity-60"
        >
          ${iconSparkle("w-4 h-4")}
          <span>${isLoading ? "Türkçe Instagram postu hazırlanıyor..." : isCustom ? "Çevir ve Instagram Postu Üret" : "Instagram Postu Üret"}</span>
        </button>

        ${
          error
            ? `<div role="alert" class="p-3 rounded-xl bg-bg-surface border border-accent-crimson caption-4 text-ink-primary">${escapeHtml(error)}</div>`
            : ""
        }
      </div>

      <!-- Right Column: Live Visual Preview & Copyable Output -->
      <div class="lg:col-span-7 space-y-4">
        ${
          isLoading
            ? `
              <div class="p-6 rounded-2xl bg-bg-surface border border-bg-elevated space-y-4" aria-busy="true">
                <div class="h-5 w-1/3 rounded bg-bg-elevated skeleton-block"></div>
                <div class="aspect-[4/5] max-w-xs mx-auto rounded-xl bg-bg-elevated skeleton-block"></div>
                <div class="h-4 w-full rounded bg-bg-elevated skeleton-block"></div>
                <div class="h-4 w-4/5 rounded bg-bg-elevated skeleton-block"></div>
              </div>
            `
            : result?.instagram
            ? renderInstagramResultPanel({
                result,
                sourceItem,
                format,
                tone,
                selectedImage,
                images: uniqueImages
              })
            : renderPreGenerateVisualPreview({
                sourceItem,
                format,
                tone,
                selectedImage
              })
        }
      </div>
    </div>
  `;
}

function formatCoverSectionTitle(category) {
  const raw = String(category || "").trim();
  const map = {
    "Rotten Tomatoes Haberleri": "Sinema Haberleri",
    "Film Hafızası Haberleri": "Sinema Gündemi",
    "MUBİ Film Önerileri": "Film Önerileri",
    "Uluslararası Festivaller": "Uluslararası Festivaller",
    "Türkiye'deki Festivaller": "Türkiye'deki Festivaller",
    "Film Destek Fonları": "Film Destek Fonları",
    "Anime Sineması": "Anime Sineması"
  };
  return map[raw] || raw || "Sinema Gündemi";
}

function renderCoverPreviewCard({
  coverTitle,
  coverSubtitle,
  categoryBadge,
  format,
  tone,
  imageUrl
}) {
  const theme = TONE_VISUAL_THEMES[tone] || TONE_VISUAL_THEMES.editorial;
  const isReels = format === "reels";
  const aspectClass = isReels ? "aspect-[9/16] max-w-[260px] mx-auto" : "aspect-[4/5] w-full";
  const ratioLabel = isReels ? "9:16" : "4:5";
  const sectionTitle = formatCoverSectionTitle(categoryBadge);

  return `
    <div
      class="relative ${aspectClass} rounded-xl overflow-hidden flex flex-col justify-between p-5 select-none shadow-lg"
      style="background-color: ${theme.bg}; border: 1px solid ${theme.frame ? theme.accent : "rgba(255,255,255,0.12)"};"
    >
      ${
        imageUrl
          ? `
            <img
              src="${escapeHtml(imageUrl)}"
              alt="${escapeHtml(coverTitle)}"
              referrerpolicy="no-referrer"
              onerror="this.style.display='none'"
              class="absolute inset-0 w-full h-full object-cover"
            />
            <div
              class="absolute inset-0"
              style="background: linear-gradient(180deg, ${theme.scrimTop} 0%, ${theme.scrimMid} 48%, ${theme.scrimBot} 100%);"
            ></div>
          `
          : ""
      }

      ${
        theme.frame
          ? `<div class="pointer-events-none absolute inset-2.5 rounded-lg" style="border: 1px solid ${theme.accent}66;"></div>`
          : ""
      }

      <!-- Main Typography -->
      <div class="relative z-10 space-y-2.5 mt-auto pt-8">
        <div class="w-10 h-1 rounded-full" style="background-color: ${theme.bar};"></div>
        <h4 class="font-serif text-xl sm:text-2xl font-semibold text-[#F4F1EA] leading-snug drop-shadow-sm">
          ${escapeHtml(coverTitle)}
        </h4>
        ${
          coverSubtitle
            ? `<p class="text-xs text-[#E5E0D5]/90 leading-relaxed line-clamp-3">${escapeHtml(coverSubtitle)}</p>`
            : ""
        }
      </div>

      <!-- Bottom Bar (Editorial Section Title left, Format/Handle right) -->
      <div class="relative z-10 pt-3 mt-4 border-t border-white/15 flex items-center justify-between gap-2 text-[10px] text-[#D6D1C6]">
        <span class="truncate">${escapeHtml(sectionTitle)}</span>
        <span class="font-mono font-semibold shrink-0" style="color: ${theme.accent};">${ratioLabel} · @CINEMAG</span>
      </div>
    </div>
  `;
}

function renderPreGenerateVisualPreview({ sourceItem, format, tone, selectedImage }) {
  const previewTitle = sourceItem?.title || "Paylaşıma Hazır Instagram Paketi";
  const previewSub = sourceItem
    ? String(sourceItem.synopsis || sourceItem.summary || "Format ve üslubu seçip üret butonuna basın.")
    : "Format, üslup ve görseli seçip üret butonuna basın. Kapak PNG, Türkçe kanca, caption ve hashtag seti tek seferde hazırlanır.";

  return `
    <div class="h-full rounded-2xl bg-bg-surface border border-bg-elevated p-6 flex flex-col items-center justify-center gap-4">
      <div class="w-full max-w-[290px]">
        ${renderCoverPreviewCard({
          coverTitle: previewTitle,
          coverSubtitle: previewSub,
          categoryBadge: sourceItem?.category || "CINEMAG",
          sourceCredit: sourceItem?.source || "CINEMAG",
          format,
          tone,
          imageUrl: selectedImage
        })}
      </div>
      <p class="caption-4 text-ink-secondary text-center max-w-md">
        Seçtiğiniz görsel, format (${format === "reels" ? "1080×1920" : "1080×1350"}) ve üslup canlı önizlemeye yansır. Üret butonuna basarak Gemini ile profesyonel metni oluşturun.
      </p>
    </div>
  `;
}

function buildReadyInstagramText(ig) {
  const parts = [];
  if (ig.hook) parts.push(ig.hook);
  if (ig.caption) parts.push(ig.caption);
  if (ig.cta) parts.push(ig.cta);
  if (Array.isArray(ig.hashtags) && ig.hashtags.length) {
    parts.push(ig.hashtags.join(" "));
  }
  return parts.join("\n\n");
}

function renderInstagramResultPanel({ result, sourceItem, format, tone, selectedImage, images = [] }) {
  const ig = result.instagram;
  const categoryBadge = sourceItem?.category || "CINEMAG";
  const sourceCredit = sourceItem?.source || "CINEMAG";
  const readyText = buildReadyInstagramText(ig);
  const dimLabel = format === "reels" ? "1080×1920 PNG" : "1080×1350 PNG";

  return `
    <div class="space-y-5">
      <div class="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <!-- 1. Görsel Önizleme ve İndirme -->
        <div class="md:col-span-5 space-y-3">
          ${renderCoverPreviewCard({
            coverTitle: ig.coverTitle,
            coverSubtitle: ig.coverSubtitle,
            categoryBadge,
            sourceCredit,
            format,
            tone,
            imageUrl: selectedImage
          })}

          <button type="button" data-ig-download-png class="w-full btn-ghost">
            ${iconDownload("w-4 h-4")}
            <span>Kapak İndir (${dimLabel})</span>
          </button>
        </div>

        <!-- 2. Düzenlenebilir Tek Parça Paylaşım Metni -->
        <div class="md:col-span-7 flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <label for="ig-ready-text" class="title-4 text-ink-primary">Paylaşıma Hazır Metin</label>
            <span class="caption-5 text-accent-emerald">Taslaklara kaydedildi</span>
          </div>

          <textarea
            id="ig-ready-text"
            rows="13"
            class="w-full p-4 rounded-xl bg-bg-surface border border-bg-elevated focus:border-accent-crimson body-6 text-ink-primary leading-relaxed focus:outline-none transition-colors duration-300"
          >${escapeHtml(readyText)}</textarea>

          <div class="flex flex-wrap items-center justify-between gap-2">
            <span id="ig-char-count" class="caption-5 font-mono text-ink-secondary">${readyText.length} / 2200 karakter</span>
            <div class="flex items-center gap-2">
              <button type="button" data-ig-copy-tags class="btn-secondary">Etiketleri Kopyala</button>
              <button type="button" data-ig-copy-full class="btn-primary">Metni Kopyala</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 3. Slaytlar (Carousel / Reels için) -->
      ${
        ig.slides.length > 1
          ? `
            <div class="p-4 rounded-xl bg-bg-surface border border-bg-elevated space-y-3">
              <div class="flex items-center justify-between">
                <span class="title-4 text-ink-primary">${format === "reels" ? "Reels Sahne Akışı" : "Carousel Slaytları"} (${ig.slides.length})</span>
                <button type="button" data-ig-copy-slides class="caption-3 text-accent-crimson hover:underline">Tüm slaytları kopyala</button>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                ${ig.slides
                  .map((s, idx) => {
                    const slideImg = images.length > 0 ? images[idx % images.length] : selectedImage;
                    return `
                  <div class="p-3 rounded-lg bg-bg-base border border-bg-elevated space-y-2 flex flex-col justify-between">
                    <div class="space-y-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-mono caption-5 text-accent-crimson">${String(idx + 1).padStart(2, "0")} / ${String(ig.slides.length).padStart(2, "0")}</span>
                        <button type="button" data-ig-download-slide="${idx}" class="inline-flex items-center gap-1 caption-5 text-accent-gold hover:underline">
                          ${iconDownload("w-3 h-3")}
                          <span>PNG</span>
                        </button>
                      </div>
                      ${
                        slideImg
                          ? `<div class="h-20 w-full rounded overflow-hidden border border-bg-elevated bg-bg-surface"><img src="${escapeHtml(slideImg)}" alt="" referrerpolicy="no-referrer" onerror="this.parentElement.style.display='none'" class="w-full h-full object-cover" /></div>`
                          : ""
                      }
                      <h5 class="title-4 text-ink-primary">${escapeHtml(s.title)}</h5>
                      <p class="caption-4 text-ink-secondary">${escapeHtml(s.body)}</p>
                    </div>
                  </div>
                `;
                  })
                  .join("")}
              </div>
            </div>
          `
          : ""
      }
    </div>
  `;
}

export function renderInstagramDraftsView(drafts) {
  if (!drafts.length) {
    return `
      <div class="py-16 text-center space-y-3">
        <h3 class="heading-6 text-ink-primary">Henüz kaydedilmiş Instagram taslağı yok</h3>
        <p class="body-6 text-ink-secondary">Post Oluştur sekmesinden ürettiğiniz içerikler otomatik olarak burada saklanır.</p>
      </div>
    `;
  }

  return `
    <div class="space-y-3">
      ${drafts
        .map(
          d => `
        <div class="p-4 rounded-xl bg-bg-surface border border-bg-elevated flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="flex items-center gap-3 min-w-0">
            ${
              d.selectedImage || d.sourceItem?.imageUrl
                ? `<img src="${escapeHtml(d.selectedImage || d.sourceItem?.imageUrl)}" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none'" class="w-14 h-16 rounded-lg object-cover border border-bg-elevated shrink-0" />`
                : ""
            }
            <div class="space-y-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2 caption-5">
                <span class="font-mono px-2 py-0.5 rounded bg-bg-base border border-bg-elevated text-accent-gold">${escapeHtml((d.format || "carousel").toUpperCase())}</span>
                <span class="px-2 py-0.5 rounded bg-bg-base border border-bg-elevated text-ink-secondary">${escapeHtml(d.tone || "editorial")}</span>
                <span class="text-ink-secondary">${formatDateTR(d.createdAt)}</span>
              </div>
              <h4 class="title-3 text-ink-primary truncate">${escapeHtml(d.instagram.coverTitle)}</h4>
              <p class="caption-4 text-ink-secondary line-clamp-2">${escapeHtml(d.instagram.hook)}</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" data-ig-load-draft="${escapeHtml(d.draftId)}" class="btn-secondary">Aç</button>
            <button type="button" data-ig-copy-draft="${escapeHtml(d.draftId)}" class="btn-primary">Kopyala</button>
            <button type="button" data-ig-delete-draft="${escapeHtml(d.draftId)}" class="btn-secondary text-accent-crimson">Sil</button>
          </div>
        </div>
      `
        )
        .join("")}
    </div>
  `;
}

function loadCanvasImage(imageUrl) {
  return new Promise(resolve => {
    if (!imageUrl) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 9000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    if (imageUrl.startsWith("data:")) {
      img.src = imageUrl;
    } else if (/^https?:\/\//i.test(imageUrl)) {
      img.src = `/api/image-proxy?url=${encodeURIComponent(imageUrl)}`;
    } else {
      img.src = imageUrl;
    }
  });
}

function drawCoverImage(ctx, img, targetW, targetH) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const targetRatio = targetW / targetH;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > targetRatio) {
    sw = img.naturalHeight * targetRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / targetRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
}

/**
 * Generates a high-resolution 1080x1350 (4:5) or 1080x1920 (9:16) Instagram PNG via Canvas,
 * embedding the chosen article/manual photo with tone-matched editorial styling.
 */
export async function downloadInstagramCoverPNG({
  coverTitle,
  coverSubtitle,
  category,
  source,
  format = "carousel",
  tone = "editorial",
  imageUrl = "",
  slideLabel = ""
}) {
  const isReels = format === "reels";
  const W = 1080;
  const H = isReels ? 1920 : 1350;
  const theme = TONE_VISUAL_THEMES[tone] || TONE_VISUAL_THEMES.editorial;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // 1. Base background
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);

  // 2. Article or manual photo (CORS-safe via data: or /api/image-proxy)
  const loadedImg = await loadCanvasImage(imageUrl);
  if (loadedImg) {
    drawCoverImage(ctx, loadedImg, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, theme.scrimTop);
    grad.addColorStop(0.45, theme.scrimMid);
    grad.addColorStop(1, theme.scrimBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else {
    // Subtle geometric aperture motif when typographic-only
    ctx.strokeStyle = "rgba(197, 160, 89, 0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W - 200, 280, 220, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W - 200, 280, 140, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Optional outer editorial frame
  if (theme.frame) {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, W - 96, H - 96);
  }

  // 4. Optional subtle slide counter (only for carousel/reels slides; top stays clean on covers)
  const padX = 92;
  if (slideLabel) {
    ctx.fillStyle = theme.accent;
    ctx.font = '600 24px "Geist Mono", monospace';
    const slW = ctx.measureText(slideLabel).width;
    ctx.fillText(slideLabel, W - padX - slW, 120);
  }

  // 5. Accent Bar + Wrapped Title + Subtitle (anchored cleanly above footer)
  const titleFontSize = isReels ? 76 : 68;
  ctx.font = `700 ${titleFontSize}px "Newsreader", Georgia, serif`;
  const titleLines = wrapCanvasText(ctx, String(coverTitle || ""), W - padX * 2, 4);

  ctx.font = '500 34px "Manrope", sans-serif';
  const subLines = wrapCanvasText(ctx, String(coverSubtitle || ""), W - padX * 2, 4);

  const footerY = H - 150;
  const titleLineH = isReels ? 94 : 84;
  const subLineH = 48;
  const totalBlockH = 36 + titleLines.length * titleLineH + (subLines.length ? 26 + subLines.length * subLineH : 0);
  let y = Math.max(isReels ? 820 : 520, footerY - totalBlockH - 50);

  ctx.fillStyle = theme.bar;
  ctx.fillRect(padX, y, 112, 10);
  y += 80;

  ctx.fillStyle = "#F4F1EA";
  ctx.font = `700 ${titleFontSize}px "Newsreader", Georgia, serif`;
  titleLines.forEach(line => {
    ctx.fillText(line, padX, y);
    y += titleLineH;
  });

  if (subLines.length) {
    y += 18;
    ctx.fillStyle = "#E5E0D5";
    ctx.font = '500 34px "Manrope", sans-serif';
    subLines.forEach(line => {
      ctx.fillText(line, padX, y);
      y += subLineH;
    });
  }

  // 6. Bottom Divider, Section Title (bottom-left, unframed) & Format Tag (bottom-right)
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, footerY);
  ctx.lineTo(W - padX, footerY);
  ctx.stroke();

  ctx.fillStyle = theme.accent;
  ctx.font = '600 24px "Geist Mono", monospace';
  const tag = `${isReels ? "9:16" : "4:5"} · @CINEMAG`;
  const tagW = ctx.measureText(tag).width;
  ctx.fillText(tag, W - padX - tagW, footerY + 56);

  const sectionTitle = formatCoverSectionTitle(category);
  ctx.fillStyle = "#D6D1C6";
  ctx.font = '500 26px "Manrope", sans-serif';
  ctx.fillText(sectionTitle, padX, footerY + 56, W - padX * 2 - tagW - 24);

  const link = document.createElement("a");
  const slug = String(coverTitle || "cinemag-post")
    .toLowerCase()
    .replace(/[^a-z0-9çğıöşü]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const suffix = slideLabel ? `-${slideLabel.toLowerCase().replace(/[^a-z0-9]+/g, "")}` : "";
  link.download = `cinemag-ig-${slug || "post"}${suffix}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function wrapCanvasText(ctx, text, maxWidth, maxLines) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}
