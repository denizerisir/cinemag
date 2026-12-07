import {
  renderAiAnswer,
  renderAiError,
  renderAiModalShell,
  renderAiSkeleton
} from "./components/aiModal.js";
import {
  iconClose,
  iconRefresh,
  iconSearch,
  iconSignOut,
  iconSparkle
} from "./components/icons.js";
import {
  downloadInstagramCoverPNG,
  renderInstagramCreateView,
  renderInstagramDraftsView,
  renderInstagramModalShell
} from "./components/instagramModal.js";
import { renderLoginScreen } from "./components/loginView.js";
import { renderFilmPoster } from "./components/poster.js";
import { MUBI_CATEGORIES, NAV_TABS, OFFICIAL_SOURCES } from "./data/constants.js";
import { CinemagDB, normalizeCanonicalUrl } from "./db/cinemagDB.js";
import {
  askGeminiAssistant,
  callRefreshBackend,
  callTranslateItemsBackend,
  fetchSession,
  generateInstagramPost,
  loginAsDemo,
  loginWithCredentials,
  logoutSession
} from "./services/api.js";
import "./styles/main.css";
import {
  debounce,
  downloadJSONFile,
  escapeHtml,
  formatDateTR,
  initScrollReveals,
  showToast
} from "./utils/helpers.js";
import {
  renderAboutView,
  renderAnimeView,
  renderArchiveView,
  renderFestivalView,
  renderFundsView,
  renderHomeView,
  renderMubiView,
  renderNewsFeedView,
  renderNotFoundView
} from "./views/views.js";

const AppState = {
  authenticated: false,
  user: null,
  geminiConfigured: false,
  allowDemo: true,
  activeTab: "home",
  mubiCategory: "Tümü",
  mubiSearch: "",
  mubiCatScrollLeft: 0,
  mubiCatScrollToActive: false,
  intlFestivalFilter: "Tümü",
  trFestivalFilter: "Tümü",
  fundScope: "Tümü",
  fundSearch: "",
  animeSearch: "",
  rtSearch: "",
  fhSearch: "",
  archiveCategory: "Tümü",
  archiveSort: "archived-desc",
  archiveSearch: "",
  archiveSubTab: "records",
  pages: {},
  aiMode: "recommend",
  igTab: "create",
  igSourceItem: null,
  igFormat: "carousel",
  igTone: "editorial",
  igExtraNote: "",
  igImages: [],
  igSelectedImage: "",
  homeIgImages: [],
  homeIgSelectedImage: "",
  igLoading: false,
  igResult: null,
  igError: "",
  isSyncing: false,
  confirmCallback: null,
  detailGalleryImages: [],
  detailGalleryTitle: "",
  lightboxImages: [],
  lightboxIndex: 0,
  lightboxTitle: ""
};

const LEGAL_CONTENT = {
  privacy: {
    title: "Gizlilik Politikası",
    body: "CINEMAG yerel NSQL veri tabanını tarayıcınızın localStorage alanında saklar. Oturum kimlik doğrulaması yalnızca sunucu tarafında imzalanmış HttpOnly çerez üzerinden yürütülür ve üçüncü taraf izleyici çerezleri kullanılmaz. Gemini API istekleri sunucu fonksiyonu aracılığıyla iletilir."
  },
  terms: {
    title: "Kullanım Koşulları",
    body: "CINEMAG üzerindeki tüm film, festival ve destek fonu özetleri özgün Türkçe editöryel derlemelerdir. Resmî kaynak bağlantıları her içerik kartında korunur. Güncel başvuru tarihleri ve katalog hakları için ilgili kurumun resmî sayfası esas alınmalıdır."
  }
};

function isReadOnlyGuest() {
  return AppState.user?.role === "viewer";
}

function requireEditorRole(actionLabel) {
  if (!isReadOnlyGuest()) return true;
  showToast(
    `Misafir oturumu yalnızca önizleme modundadır. ${actionLabel} için editör hesabıyla giriş yapın.`,
    "warning"
  );
  return false;
}

function applyReadOnlyGuards() {
  if (!isReadOnlyGuest()) return;
  const restrictedSelectors = [
    "[data-trigger-refresh]",
    "[data-open-ai]",
    "[data-open-ig]",
    "[data-home-ig-submit]",
    "#home-ig-title",
    "#home-ig-text",
    "[data-ig-copy-draft]",
    "[data-ig-download-draft-png]",
    "[data-export-json]",
    "[data-archive-single]",
    "[data-delete-article]",
    "[data-restore-archive]",
    "[data-delete-archive]",
    "[data-reset-db]",
    "[data-save-backend]",
    "#backend-url-input"
  ].join(", ");

  document.querySelectorAll(restrictedSelectors).forEach(el => {
    el.setAttribute("aria-disabled", "true");
    el.setAttribute("title", "Misafir oturumunda devre dışı (Salt önizleme)");
    el.classList.add("opacity-50", "cursor-not-allowed");
    if (el.tagName === "INPUT") {
      el.setAttribute("readonly", "readonly");
    }
  });
}

/* ==================== AUTHENTICATED APP SHELL ==================== */

function renderAppShell() {
  const root = document.getElementById("app-root");
  root.innerHTML = `
    <div class="min-h-screen flex flex-col lg:flex-row bg-bg-black text-ink-primary">
      <!-- ==================== DESKTOP LEFT EDITORIAL SIDEBAR ==================== -->
      <aside class="hidden lg:flex lg:flex-col w-72 shrink-0 bg-bg-surface border-r border-bg-elevated sticky top-0 h-screen p-5 justify-between overflow-y-auto">
        <div class="space-y-5">
          <!-- Brand Header -->
          <button type="button" data-nav="home" class="text-left group focus:outline-none block w-full">
            <div class="flex items-center gap-2.5">
              <span class="w-2.5 h-2.5 rounded-full bg-accent-crimson shrink-0"></span>
              <span class="font-serif text-2xl font-semibold tracking-tight text-ink-primary group-hover:text-accent-crimson transition-colors duration-300">CINEMAG</span>
            </div>
            <p class="caption-4 text-ink-secondary mt-0.5 pl-5">Bağımsız Sinema İçerik Masası</p>
          </button>

          <!-- Global Search -->
          <div class="relative">
            <input
              id="global-search-input"
              type="text"
              placeholder="Film, yönetmen, fon ara..."
              class="w-full min-h-[40px] bg-bg-base border border-bg-elevated focus:border-accent-crimson rounded-xl pl-9 pr-3 py-2 caption-4 text-ink-primary placeholder-ink-secondary focus:outline-none transition-colors duration-300"
            />
            <span class="text-ink-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              ${iconSearch("w-4 h-4")}
            </span>
          </div>

          <!-- Numbered Curation Nav -->
          <div class="space-y-2">
            <p class="caption-5 uppercase tracking-[0.14em] text-ink-secondary px-2">Başlıklar</p>
            <nav id="desktop-nav-links" aria-label="Ana menü" class="flex flex-col gap-1"></nav>
          </div>
        </div>

        <!-- Bottom Pinned Status Card -->
        <div class="pt-4 mt-4 border-t border-bg-elevated space-y-2.5">
          <div class="p-3.5 rounded-xl bg-bg-base border border-bg-elevated space-y-2">
            <div class="flex items-center justify-between caption-4 text-ink-secondary">
              <span>Arşivlenen kayıt</span>
              <strong id="sidebar-archive-count" class="font-mono text-ink-primary">0</strong>
            </div>
            <div class="flex items-center justify-between caption-5 text-ink-secondary">
              <span>Son güncelleme</span>
              <span id="header-last-sync" class="font-mono text-ink-primary truncate max-w-[125px]">Henüz yok</span>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button id="btn-master-refresh" type="button" data-trigger-refresh class="btn-primary py-2 px-2.5 min-h-[38px] caption-3">
              <span id="refresh-icon-wrap" class="inline-flex">${iconRefresh("w-3.5 h-3.5")}</span>
              <span>Yenile</span>
            </button>
            <button type="button" data-logout class="btn-secondary py-2 px-2.5 min-h-[38px] caption-3 hover:text-accent-crimson" title="${escapeHtml(AppState.user?.email || "")}">
              ${iconSignOut("w-3.5 h-3.5")}
              <span>Çıkış</span>
            </button>
          </div>
        </div>
      </aside>

      <!-- ==================== MAIN CONTENT COLUMN ==================== -->
      <div class="flex-1 min-w-0 flex flex-col">
        <!-- Mobile Header -->
        <header class="lg:hidden sticky top-0 z-40 bg-bg-base/95 backdrop-blur-md border-b border-bg-elevated px-4 py-3 flex items-center justify-between gap-3">
          <button type="button" data-nav="home" class="flex items-center gap-2 focus:outline-none">
            <span class="w-2.5 h-2.5 rounded-full bg-accent-crimson"></span>
            <span class="font-serif text-xl font-semibold text-ink-primary">CINEMAG</span>
          </button>
          <div class="flex items-center gap-2">
            <button type="button" data-trigger-refresh class="btn-primary py-1.5 px-3 min-h-[36px] caption-3">
              ${iconRefresh("w-3.5 h-3.5")}
              <span>Yenile</span>
            </button>
            <button
              id="btn-mobile-menu"
              type="button"
              data-toggle-mobile
              class="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-bg-surface border border-bg-elevated text-ink-primary"
              aria-label="Menüyü aç"
              aria-expanded="false"
            >
              <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <line x1="4" y1="7" x2="20" y2="7"/>
                <line x1="4" y1="12" x2="20" y2="12"/>
                <line x1="4" y1="17" x2="20" y2="17"/>
              </svg>
            </button>
          </div>
        </header>

        ${isReadOnlyGuest()
      ? `
              <div class="bg-bg-warm border-b border-bg-elevated px-5 sm:px-10 py-2 flex items-center justify-between gap-2 caption-4">
                <span class="text-accent-gold font-medium">Salt Önizleme Modu</span>
                <button type="button" data-logout class="caption-3 text-accent-crimson hover:underline">
                  Editör girişi yap →
                </button>
              </div>
            `
      : ""
    }

        <!-- Global Search Overlay Panel -->
        <div id="global-search-panel" class="hidden max-w-5xl w-full mx-auto px-5 sm:px-10 pt-6">
          <div class="bg-bg-base border border-accent-crimson rounded-2xl p-5 shadow-sm">
            <div class="flex items-center justify-between gap-4 pb-3 border-b border-bg-elevated">
              <div>
                <h2 class="heading-6 text-ink-primary">Arama Sonuçları</h2>
                <p id="global-search-meta" class="caption-4 text-ink-secondary mt-0.5"></p>
              </div>
              <button type="button" data-clear-search class="btn-secondary">Kapat</button>
            </div>
            <div id="global-search-results" class="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3"></div>
          </div>
        </div>

        <!-- Main Dynamic Viewport -->
        <main id="app-main" class="flex-1 max-w-5xl w-full mx-auto px-5 sm:px-10 py-6 sm:py-8"></main>

        <!-- Minimal Editorial Footer -->
        <footer class="border-t border-bg-elevated bg-bg-surface/60 mt-8">
          <div class="max-w-5xl mx-auto px-5 sm:px-10 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 caption-4 text-ink-secondary">
            <span>© ${new Date().getFullYear()} <strong class="font-serif text-ink-primary font-semibold ml-1">CINEMAG</strong></span>
            <div class="flex flex-wrap items-center gap-4">
              <button type="button" data-open-legal="privacy" class="hover:text-ink-primary transition-colors duration-300">Gizlilik</button>
              <button type="button" data-open-legal="terms" class="hover:text-ink-primary transition-colors duration-300">Koşullar</button>
            </div>
          </div>
        </footer>
      </div>
    </div>

    <!-- Full-Height Mobile Navigation Drawer -->
    <div id="mobile-drawer" class="fixed inset-0 z-50 hidden">
      <div class="absolute inset-0 bg-ink-primary/40 backdrop-blur-sm" data-close-mobile></div>
      <aside class="relative ml-auto w-80 max-w-[90vw] h-full bg-bg-surface border-l border-bg-elevated flex flex-col p-6 overflow-y-auto">
        <div class="flex items-center justify-between pb-4 border-b border-bg-elevated">
          <div>
            <span class="font-serif text-xl font-semibold text-ink-primary block">CINEMAG</span>
            <span class="caption-5 text-ink-secondary">${escapeHtml(AppState.user?.email || "")}</span>
          </div>
          <button type="button" data-close-mobile class="p-2 rounded-lg bg-bg-base border border-bg-elevated text-ink-secondary hover:text-ink-primary" aria-label="Menüyü kapat">
            ${iconClose("w-5 h-5")}
          </button>
        </div>

        <div class="my-4 relative">
          <input
            id="mobile-search-input"
            type="text"
            placeholder="Tüm platformda ara..."
            class="w-full min-h-[42px] bg-bg-base border border-bg-elevated focus:border-accent-crimson rounded-xl pl-9 pr-3 py-2 body-6 text-ink-primary placeholder-ink-secondary focus:outline-none"
          />
          <span class="text-ink-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
            ${iconSearch("w-4 h-4")}
          </span>
        </div>

        <nav id="mobile-nav-links" aria-label="Mobil menü" class="flex flex-col gap-1 flex-1"></nav>

        <div class="pt-4 mt-4 border-t border-bg-elevated space-y-2">
          <button type="button" data-trigger-refresh data-close-mobile class="w-full btn-primary">
            ${iconRefresh("w-4 h-4")}
            <span>Yenile</span>
          </button>
          <button type="button" data-logout class="w-full btn-secondary text-accent-crimson">
            ${iconSignOut("w-4 h-4")}
            <span>Çıkış</span>
          </button>
        </div>
      </aside>
    </div>

    <!-- Detail Modal -->
    <div id="detail-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true">
      <div class="absolute inset-0 bg-ink-primary/45 backdrop-blur-sm" data-close-detail></div>
      <div class="relative z-10 w-full max-w-3xl max-h-[90vh] bg-bg-base border border-bg-elevated rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div class="flex items-center justify-between px-6 py-4 border-b border-bg-elevated bg-bg-surface">
          <div id="detail-modal-badges" class="flex flex-wrap items-center gap-2"></div>
          <button type="button" data-close-detail class="p-2 rounded-lg bg-bg-base border border-bg-elevated hover:border-accent-crimson text-ink-secondary hover:text-ink-primary transition-colors duration-300" aria-label="Kapat">
            ${iconClose("w-5 h-5")}
          </button>
        </div>
        <div id="detail-modal-body" class="p-6 overflow-y-auto space-y-5"></div>
        <div id="detail-modal-footer" class="px-6 py-4 border-t border-bg-elevated bg-bg-surface flex flex-wrap items-center justify-between gap-3"></div>
      </div>
    </div>

    <!-- Manual Refresh (YENİLE) Progress Modal -->
    <div id="refresh-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="sync-modal-title">
      <div class="absolute inset-0 bg-ink-primary/45 backdrop-blur-sm"></div>
      <div class="relative z-10 w-full max-w-3xl max-h-[90vh] bg-bg-base border border-bg-elevated rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div class="px-6 py-4 border-b border-bg-elevated bg-bg-surface flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-lg bg-bg-base border border-bg-elevated flex items-center justify-center text-accent-crimson">
              <span id="modal-sync-spinner" class="inline-flex">${iconRefresh("w-5 h-5")}</span>
            </div>
            <div>
              <h2 id="sync-modal-title" class="heading-6 text-ink-primary">Güncelleme ve Senkronizasyon</h2>
              <p id="sync-phase-label" class="caption-4 text-ink-secondary">Hazırlanıyor...</p>
            </div>
          </div>
          <button id="btn-close-sync-modal" type="button" data-close-refresh class="hidden btn-secondary">
            Kapat
          </button>
        </div>

        <div class="p-6 overflow-y-auto space-y-5">
          <div>
            <div class="flex items-center justify-between caption-4 mb-2">
              <span id="sync-progress-text" class="text-ink-primary">İşlem başlatılıyor...</span>
              <span id="sync-progress-percent" class="font-mono text-accent-crimson">0%</span>
            </div>
            <div class="w-full h-2 bg-bg-surface rounded-full overflow-hidden border border-bg-elevated">
              <div id="sync-progress-bar" class="h-full bg-accent-crimson transition-all duration-300 ease-editorial" style="width: 0%"></div>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between mb-2 gap-2">
              <h3 class="caption-3 uppercase tracking-wider text-ink-secondary">Resmî Kaynak Kontrolü (${OFFICIAL_SOURCES.length})</h3>
            </div>
            <div id="sync-source-list" class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1"></div>
          </div>

          <div id="sync-final-report" class="hidden p-4 rounded-xl border caption-4 space-y-2"></div>
        </div>
      </div>
    </div>

    <!-- Custom Confirmation Modal -->
    <div id="confirm-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-4" role="dialog" aria-modal="true">
      <div class="absolute inset-0 bg-ink-primary/45 backdrop-blur-sm" data-close-confirm></div>
      <div class="relative z-10 w-full max-w-md bg-bg-base border border-bg-elevated rounded-2xl shadow-2xl p-6 space-y-4">
        <h3 id="confirm-modal-title" class="heading-6 text-ink-primary">Onay Gerekli</h3>
        <p id="confirm-modal-message" class="body-6 text-ink-secondary"></p>
        <div class="flex items-center justify-end gap-3 pt-2">
          <button type="button" data-close-confirm class="btn-secondary">Vazgeç</button>
          <button id="confirm-modal-ok" type="button" class="btn-primary">Onayla</button>
        </div>
      </div>
    </div>

    <!-- Legal Modal -->
    <div id="legal-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-4" role="dialog" aria-modal="true">
      <div class="absolute inset-0 bg-ink-primary/45 backdrop-blur-sm" data-close-legal></div>
      <div class="relative z-10 w-full max-w-lg bg-bg-base border border-bg-elevated rounded-2xl shadow-2xl p-6 space-y-4">
        <div class="flex items-center justify-between gap-3">
          <h3 id="legal-modal-title" class="heading-6 text-ink-primary"></h3>
          <button type="button" data-close-legal class="p-2 rounded-lg bg-bg-surface text-ink-secondary hover:text-ink-primary" aria-label="Kapat">
            ${iconClose("w-5 h-5")}
          </button>
        </div>
        <p id="legal-modal-body" class="body-6 text-ink-secondary"></p>
        <div class="flex justify-end pt-2">
          <button type="button" data-close-legal class="btn-primary">Anladım</button>
        </div>
      </div>
    </div>

    ${renderAiModalShell(AppState.geminiConfigured)}
    ${renderInstagramModalShell(AppState.geminiConfigured)}

    <!-- Popup Lightbox Slider Modal -->
    <div id="lightbox-modal" class="fixed inset-0 z-[60] hidden flex-col items-center justify-between p-4 sm:p-6" role="dialog" aria-modal="true" aria-label="Görsel Galerisi">
      <div class="absolute inset-0 bg-bg-black/90 backdrop-blur-md" data-close-lightbox></div>

      <div class="relative z-10 w-full max-w-6xl flex items-center justify-between gap-3 text-ink-primary">
        <div class="flex items-center gap-3 min-w-0">
          <span id="lightbox-counter" class="px-2.5 py-1 rounded-lg bg-bg-surface border border-bg-elevated font-mono caption-4 text-accent-gold shrink-0">1 / 1</span>
          <p id="lightbox-title" class="caption-3 text-ink-primary truncate"></p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <a id="lightbox-open-raw" href="#" target="_blank" rel="noopener noreferrer" class="px-3 py-2 rounded-lg bg-bg-surface hover:bg-bg-warm border border-bg-elevated hover:border-accent-gold caption-4 text-accent-gold transition-colors">
            Orijinali Aç ↗
          </a>
          <button type="button" data-close-lightbox class="p-2 rounded-lg bg-bg-surface hover:bg-accent-crimson text-ink-primary hover:text-white border border-bg-elevated transition-colors" aria-label="Galeriyi kapat">
            ${iconClose("w-5 h-5")}
          </button>
        </div>
      </div>

      <div class="relative z-10 w-full max-w-6xl flex-1 flex items-center justify-center gap-3 my-3 min-h-0">
        <button id="lightbox-prev" type="button" data-lightbox-prev aria-label="Önceki görsel" class="shrink-0 w-11 h-11 rounded-full bg-bg-surface/90 hover:bg-accent-crimson text-ink-primary hover:text-white border border-bg-elevated inline-flex items-center justify-center text-xl transition-colors">
          ‹
        </button>
        <div class="flex-1 h-full flex items-center justify-center min-w-0">
          <img id="lightbox-img" src="" alt="" referrerpolicy="no-referrer" class="max-h-[75vh] max-w-full object-contain rounded-xl shadow-2xl border border-bg-elevated bg-bg-black" />
        </div>
        <button id="lightbox-next" type="button" data-lightbox-next aria-label="Sonraki görsel" class="shrink-0 w-11 h-11 rounded-full bg-bg-surface/90 hover:bg-accent-crimson text-ink-primary hover:text-white border border-bg-elevated inline-flex items-center justify-center text-xl transition-colors">
          ›
        </button>
      </div>

      <div id="lightbox-thumbs" class="relative z-10 w-full max-w-4xl flex items-center justify-center gap-2 overflow-x-auto py-1"></div>
    </div>

    <!-- Scroll-to-Top Floating Button -->
    <button
      id="btn-scroll-top"
      type="button"
      aria-label="Yukarı kaydır"
      title="Yukarı kaydır"
      class="fixed bottom-20 right-6 z-40 w-11 h-11 rounded-full bg-bg-base hover:bg-accent-crimson text-ink-primary hover:text-white border border-bg-elevated hover:border-accent-crimson shadow-lg inline-flex items-center justify-center opacity-0 pointer-events-none translate-y-3 transition-all duration-300 ease-editorial"
    >
      <svg class="w-5 h-5" viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <line x1="128" y1="216" x2="128" y2="40"/>
        <polyline points="56 112 128 40 200 112"/>
      </svg>
    </button>

    <!-- Toast Notification Container -->
    <div id="toast-container" class="fixed bottom-36 right-6 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-3rem)] pointer-events-none"></div>
  `;

  updateHeaderStatus();
  renderNavigation();
  renderActiveView();
  bindAppShellEvents();
  applyReadOnlyGuards();
}

/* ==================== NAVIGATION, STATUS & SEARCH ==================== */

const TURKISH_NEWS_SOURCES = new Set([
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

function needsTurkishTranslation(item) {
  if (!item || (item.type !== "news" && item.type !== "mubi")) return false;
  const sample = `${item.title || ""} ${(item.synopsis || item.summary || item.content || "").slice(0, 360)}`;
  const looksEnglish =
    /\b(the|and|for|with|from|is\s+the|are\s+the|box office|weekend|holds strong|dominates|by\s+[A-Z][a-z]+\s+[A-Z][a-z]+|published\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|tagged as|announces|festival\s+opens|debut\s+features|artist\s+on\s+artist|la\s+biennale|della|puntata|scomparsa)\b/i.test(
      sample
    );
  const trChars = (sample.match(/[ğĞşŞıİ]/g) || []).length;
  const enWordHits = (
    sample.match(/\b(the|and|for|with|from|of|in|to|about|after|before|between|into|his|her|their|who|which|is|are|was|were|a|an)\b/gi) ||
    []
  ).length;
  if ((enWordHits >= 3 || looksEnglish) && trChars < 2) return true;
  if (TURKISH_NEWS_SOURCES.has(item.source)) return false;
  return !item.translatedByGemini && trChars < 2;
}

function getTabCount(tabId) {
  const articles = CinemagDB.data.articles;
  switch (tabId) {
    case "mubi":
      return articles.filter(a => a.type === "mubi" || a.category === "MUBİ Film Önerileri").length;
    case "intl-festivals":
      return articles.filter(a => a.category === "Uluslararası Festivaller").length;
    case "tr-festivals":
      return articles.filter(a => a.category === "Türkiye'deki Festivaller").length;
    case "funds":
      return articles.filter(a => a.type === "fund" || a.category === "Film Destek Fonları").length;
    case "anime":
      return articles.filter(a => a.type === "anime" || a.category === "Anime Sineması").length;
    case "rt-news":
      return articles.filter(a => a.category === "Rotten Tomatoes Haberleri").length;
    case "fh-news":
      return articles.filter(a => a.category === "Film Hafızası Haberleri").length;
    case "archive":
      return CinemagDB.data.archive_records.length;
    default:
      return null;
  }
}

function renderNavigation() {
  const desktopContainer = document.getElementById("desktop-nav-links");
  const mobileContainer = document.getElementById("mobile-nav-links");
  if (!desktopContainer || !mobileContainer) return;

  const sidebarTabs = NAV_TABS.filter(tab => tab.id !== "home");

  desktopContainer.innerHTML = sidebarTabs
    .map((tab, idx) => {
      const isActive = AppState.activeTab === tab.id;
      const num = String(idx + 1).padStart(2, "0");
      const count = getTabCount(tab.id);
      return `
      <button
        type="button"
        data-nav="${tab.id}"
        aria-current="${isActive ? "page" : "false"}"
        class="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-all duration-300 ease-editorial ${isActive
          ? "bg-bg-base border border-bg-elevated shadow-sm text-ink-primary font-semibold"
          : "border border-transparent text-ink-secondary hover:bg-bg-base/70 hover:text-ink-primary"
        }"
      >
        <span class="flex items-center gap-2.5 min-w-0">
          <span class="font-mono text-[11px] w-6 h-6 rounded-lg inline-flex items-center justify-center shrink-0 ${isActive ? "bg-accent-crimson text-white" : "bg-bg-elevated text-ink-secondary"
        }">${num}</span>
          <span class="caption-4 truncate">${escapeHtml(tab.label)}</span>
        </span>
        ${count !== null ? `<span class="font-mono caption-5 ${isActive ? "text-ink-primary font-semibold" : "text-ink-secondary"}">${count}</span>` : ""}
      </button>
    `;
    })
    .join("");

  mobileContainer.innerHTML = NAV_TABS.map((tab, idx) => {
    const isActive = AppState.activeTab === tab.id;
    const delayMs = Math.min(idx * 45, 360);
    const count = getTabCount(tab.id);
    return `
      <button
        type="button"
        data-nav="${tab.id}"
        data-close-mobile
        style="transition-delay: ${delayMs}ms"
        class="mobile-nav-item w-full min-h-[42px] flex items-center justify-between px-3.5 py-2 rounded-xl title-4 text-left transition-colors duration-300 ${isActive
        ? "bg-accent-crimson text-white"
        : "text-ink-secondary hover:text-ink-primary hover:bg-bg-base"
      }"
      >
        <span>${escapeHtml(tab.label)}</span>
        ${count !== null ? `<span class="font-mono caption-5">${count}</span>` : ""}
      </button>
    `;
  }).join("");
}

function updateHeaderStatus() {
  const lastSync = formatDateTR(CinemagDB.data.settings.lastSyncAt);
  const desktopEl = document.getElementById("header-last-sync");
  const archEl = document.getElementById("sidebar-archive-count");

  if (desktopEl) desktopEl.textContent = lastSync;
  if (archEl) archEl.textContent = String(CinemagDB.data.archive_records.length);
}

function navigateTo(tabId) {
  AppState.activeTab = tabId;
  clearGlobalSearch();
  renderNavigation();
  renderActiveView();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderActiveView() {
  const main = document.getElementById("app-main");
  if (!main) return;

  switch (AppState.activeTab) {
    case "home":
      main.innerHTML = renderHomeView(AppState);
      break;
    case "mubi":
      main.innerHTML = renderMubiView(AppState);
      break;
    case "intl-festivals":
      main.innerHTML = renderFestivalView("Uluslararası Festivaller", AppState);
      break;
    case "tr-festivals":
      main.innerHTML = renderFestivalView("Türkiye'deki Festivaller", AppState);
      break;
    case "funds":
      main.innerHTML = renderFundsView(AppState);
      break;
    case "anime":
      main.innerHTML = renderAnimeView(AppState);
      break;
    case "rt-news":
      main.innerHTML = renderNewsFeedView(
        "Rotten Tomatoes Haberleri",
        "https://www.rottentomatoes.com",
        "Rotten Tomatoes News",
        AppState
      );
      break;
    case "fh-news":
      main.innerHTML = renderNewsFeedView(
        "Film Hafızası Haberleri",
        "https://filmhafizasi.com",
        "Film Hafızası",
        AppState
      );
      break;
    case "archive":
      main.innerHTML = renderArchiveView(AppState);
      break;
    case "about":
      main.innerHTML = renderAboutView(AppState);
      break;
    default:
      main.innerHTML = renderNotFoundView();
  }

  bindViewInputs();
  initScrollReveals();
  applyReadOnlyGuards();
}

function toggleMobileMenu(forceState) {
  const drawer = document.getElementById("mobile-drawer");
  const btn = document.getElementById("btn-mobile-menu");
  if (!drawer) return;
  const shouldOpen = typeof forceState === "boolean" ? forceState : drawer.classList.contains("hidden");
  drawer.classList.toggle("hidden", !shouldOpen);
  if (btn) btn.setAttribute("aria-expanded", String(shouldOpen));

  if (shouldOpen) {
    requestAnimationFrame(() => drawer.classList.add("mobile-drawer-open"));
  } else {
    drawer.classList.remove("mobile-drawer-open");
  }
}

function handleGlobalSearch(query) {
  const panel = document.getElementById("global-search-panel");
  const resultsEl = document.getElementById("global-search-results");
  const metaEl = document.getElementById("global-search-meta");
  if (!panel || !resultsEl || !metaEl) return;

  const q = (query || "").trim().toLowerCase();
  if (!q) {
    panel.classList.add("hidden");
    return;
  }

  const matches = CinemagDB.data.articles.filter(item => {
    const haystack = [
      item.title,
      item.originalTitle,
      item.director,
      item.category,
      item.subCategory,
      item.institution,
      item.country,
      item.synopsis,
      item.summary,
      item.content,
      item.purpose
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });

  panel.classList.remove("hidden");
  metaEl.textContent = `"${query}" için yerel veri tabanında ${matches.length} kayıt bulundu.`;

  if (matches.length === 0) {
    resultsEl.innerHTML = `
      <div class="col-span-full py-8 text-center body-6 text-ink-secondary">
        Aramanızla eşleşen kayıt bulunamadı. Farklı bir film, yönetmen, festival veya fon adı deneyin.
      </div>
    `;
    return;
  }

  resultsEl.innerHTML = matches
    .slice(0, 18)
    .map(
      item => `
    <article
      data-open-article="${escapeHtml(item.id)}"
      tabindex="0"
      role="button"
      class="cursor-pointer p-4 rounded-xl bg-bg-surface border border-bg-elevated hover:border-accent-gold transition-colors duration-300 flex flex-col justify-between gap-2"
    >
      <div>
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <span class="px-2 py-0.5 rounded bg-bg-warm text-accent-gold caption-5 uppercase">
            ${escapeHtml(item.category)}
          </span>
          ${item.year ? `<span class="caption-5 font-mono text-accent-gold">${escapeHtml(item.year)}</span>` : ""}
        </div>
        <h3 class="title-3 text-ink-primary">${escapeHtml(item.title)}</h3>
        ${item.originalTitle ? `<p class="caption-5 text-ink-secondary">${escapeHtml(item.originalTitle)}</p>` : ""}
        <p class="body-6 text-ink-secondary mt-2 line-clamp-2">
          ${escapeHtml(item.synopsis || item.summary || item.purpose || "")}
        </p>
      </div>
      <div class="caption-4 text-accent-gold pt-2 border-t border-bg-elevated flex items-center justify-between">
        <span class="truncate">${escapeHtml(item.director || item.source || "")}</span>
        <span class="shrink-0">Detayı gör →</span>
      </div>
    </article>
  `
    )
    .join("");
}

function clearGlobalSearch() {
  const dInput = document.getElementById("global-search-input");
  const mInput = document.getElementById("mobile-search-input");
  if (dInput) dInput.value = "";
  if (mInput) mInput.value = "";
  const panel = document.getElementById("global-search-panel");
  if (panel) panel.classList.add("hidden");
}

/* ==================== MANUAL REFRESH ENGINE (YENİLE) ==================== */

async function triggerManualRefresh() {
  if (!requireEditorRole("Manuel senkronizasyon (YENİLE)")) return;
  if (AppState.isSyncing) return;
  AppState.isSyncing = true;

  const modal = document.getElementById("refresh-modal");
  const closeBtn = document.getElementById("btn-close-sync-modal");
  const phaseLabel = document.getElementById("sync-phase-label");
  const progressBar = document.getElementById("sync-progress-bar");
  const progressText = document.getElementById("sync-progress-text");
  const progressPct = document.getElementById("sync-progress-percent");
  const sourceListEl = document.getElementById("sync-source-list");
  const finalReportEl = document.getElementById("sync-final-report");

  modal.classList.remove("hidden");
  modal.classList.add("flex");
  closeBtn.classList.add("hidden");
  finalReportEl.classList.add("hidden");

  const setProgress = (pct, text) => {
    progressBar.style.width = `${pct}%`;
    progressPct.textContent = `${pct}%`;
    progressText.textContent = text;
  };

  const backendUrl = CinemagDB.data.settings.backendUrl || "/api/refresh";

  sourceListEl.innerHTML = OFFICIAL_SOURCES.map(
    src => `
    <div id="sync-src-${src.id}" class="p-3 rounded-lg bg-bg-surface border border-bg-elevated flex items-center justify-between gap-2">
      <div class="min-w-0">
        <p class="caption-3 text-ink-primary truncate">${escapeHtml(src.name)}</p>
        <p class="caption-5 font-mono text-ink-secondary truncate">${escapeHtml(src.domain)}</p>
      </div>
      <span class="sync-badge shrink-0 px-2 py-0.5 rounded bg-bg-elevated text-ink-secondary caption-5">Sırada</span>
    </div>
  `
  ).join("");

  // Run 2-source chunks with 5 concurrent workers; run mubi-collections in gentle 4-category batches afterward so mubi.com doesn't hit 405
  const syncStartedAt = Date.now();
  const archivedCount = 0;
  const CHUNK_SIZE = 2;
  const chunks = [];
  let mubiColSrc = null;
  let pendingBatch = [];
  for (const src of OFFICIAL_SOURCES) {
    if (src.id === "mubi-collections") {
      mubiColSrc = src;
      continue;
    }
    pendingBatch.push(src);
    if (pendingBatch.length >= CHUNK_SIZE) {
      chunks.push(pendingBatch);
      pendingBatch = [];
    }
  }
  if (pendingBatch.length > 0) {
    chunks.push(pendingBatch);
  }

  const runAsyncPool = async (items, concurrency, workerFn) => {
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= items.length) break;
        await workerFn(items[idx], idx);
      }
    });
    await Promise.all(workers);
  };

  // Already-synced (and already-Turkish) + archived canonical URLs
  const allKnownCanonical = new Set();
  for (const a of CinemagDB.data.articles || []) {
    if (a?.sourceUrl && !needsTurkishTranslation(a)) {
      const k = normalizeCanonicalUrl(a.sourceUrl);
      if (k) allKnownCanonical.add(k);
    }
  }
  for (const r of CinemagDB.data.archive_records || []) {
    if (r?.payload?.sourceUrl) {
      const k = normalizeCanonicalUrl(r.payload.sourceUrl);
      if (k) allKnownCanonical.add(k);
    }
  }
  for (const delUrl of CinemagDB.getDeletedUrls()) {
    const k = normalizeCanonicalUrl(delUrl);
    if (k) allKnownCanonical.add(k);
  }
  const deletedNoImageUrls = CinemagDB.getDeletedNoImageKeys();
  const deletedNoImageExtra = deletedNoImageUrls.length > 0 ? { deletedNoImageUrls } : null;

  const succeededSources = [];
  const failedSources = [];
  let newlyAddedCount = 0;
  let skippedExistingCount = 0;
  let totalForeignCount = 0;
  let translatedCount = 0;
  let translationEnabled = true;
  let translationModel = "";
  let translationDisabledReason = "";
  let lastChunkError = "";
  let completedSources = 0;

  phaseLabel.textContent = `${OFFICIAL_SOURCES.length} resmî kaynak paralel kontrol ediliyor...`;
  setProgress(5, "Mevcut içerikler atlanarak yalnızca yeniler taranıyor...");

  await runAsyncPool(chunks, 5, async chunk => {
    chunk.forEach(src => {
      const badgeEl = document.getElementById(`sync-src-${src.id}`)?.querySelector(".sync-badge");
      if (badgeEl) {
        badgeEl.className = "sync-badge shrink-0 px-2 py-0.5 rounded bg-bg-warm text-accent-gold caption-5";
        badgeEl.textContent = "Kontrol ediliyor...";
      }
    });

    const chunkKnownUrls = Array.from(allKnownCanonical).filter(canon =>
      chunk.some(s => canon.includes(s.domain.toLowerCase().split("/")[0]))
    );

    let chunkData = null;
    let chunkErrMsg = "Sunucu yanıt vermedi";
    try {
      // Stage 1 passes skipTranslate=true so 5 parallel workers scrape without bursting Gemini 429 limits
      chunkData = await callRefreshBackend(
        backendUrl,
        chunk.map(s => s.domain),
        chunk.map(s => s.id),
        chunkKnownUrls,
        true,
        deletedNoImageExtra
      );
    } catch (err) {
      chunkErrMsg = err?.message || "Sunucuya erişilemedi";
      lastChunkError = chunkErrMsg;
    }

    if (chunkData && Array.isArray(chunkData.items) && chunkData.items.length > 0) {
      newlyAddedCount += CinemagDB.mergeIncomingRecords(chunkData.items, { persist: false });
    }

    if (chunkData?.translation) {
      const tr = chunkData.translation;
      if (tr.enabled === false) {
        translationEnabled = false;
        if (tr.reason && !translationDisabledReason) translationDisabledReason = tr.reason;
      }
      totalForeignCount += Number(tr.totalForeignCount) || 0;
      translatedCount += Number(tr.translatedCount) || 0;
      if (tr.model && !translationModel) translationModel = tr.model;
    }

    for (const src of chunk) {
      const badgeEl = document.getElementById(`sync-src-${src.id}`)?.querySelector(".sync-badge");
      const match = Array.isArray(chunkData?.sources)
        ? chunkData.sources.find(s => s.domain === src.domain || s.id === src.id)
        : null;

      if (match && match.status === "ok") {
        if (Array.isArray(match.emptyCategories) && match.emptyCategories.length > 0) {
          match.emptyCategories.forEach(c => CinemagDB.markMubiCategoryEmpty(c));
        }
        succeededSources.push(src.domain);
        const skipped = Number(match.skippedCount) || 0;
        skippedExistingCount += skipped;
        if (badgeEl) {
          badgeEl.className = "sync-badge shrink-0 px-2 py-0.5 rounded bg-bg-elevated text-accent-emerald caption-5";
          badgeEl.textContent =
            match.fetchedCount > 0 ? `+${match.fetchedCount} Yeni` : skipped > 0 ? "Güncel" : "Senkronize";
        }
      } else {
        const reason = match?.error || chunkErrMsg;
        failedSources.push({ domain: src.domain, name: src.name, reason });
        if (badgeEl) {
          badgeEl.className = "sync-badge shrink-0 px-2 py-0.5 rounded bg-bg-elevated text-accent-crimson caption-5";
          badgeEl.textContent = "Erişilemedi";
          badgeEl.title = reason;
        }
      }
    }

    completedSources += chunk.length;
    const pctAfter = Math.min(62, Math.round((completedSources / OFFICIAL_SOURCES.length) * 62));
    setProgress(pctAfter, `Tarandı: ${completedSources}/${OFFICIAL_SOURCES.length} kaynak`);
  });

  // Stage 1b: Sync all unpopulated MUBI_CATEGORIES (+ dynamic core categories) in polite 4-category batches
  if (mubiColSrc) {
    const populatedMubiSet = new Set(
      (CinemagDB.data.articles || [])
        .filter(a => a.type === "mubi" && a.subCategory)
        .map(a => String(a.subCategory).trim())
    );
    const hiddenEmptySet = new Set(CinemagDB.getEmptyMubiCategories());
    const unpopulatedCats = MUBI_CATEGORIES.filter(c => !hiddenEmptySet.has(c) && !populatedMubiSet.has(c));
    const coreRefreshCats = ["Öne Çıkanlar", "MUBİ'de Yeni", "MUBİ Sunumları", "Popüler"].filter(
      c => !hiddenEmptySet.has(c) && !unpopulatedCats.includes(c)
    );
    const catsToSync = [...unpopulatedCats, ...coreRefreshCats];

    const mubiBadge = document.getElementById(`sync-src-${mubiColSrc.id}`)?.querySelector(".sync-badge");
    if (mubiBadge) {
      mubiBadge.className = "sync-badge shrink-0 px-2 py-0.5 rounded bg-bg-warm text-accent-gold caption-5";
      mubiBadge.textContent = "Kategoriler...";
    }

    const mubiKnownUrls = Array.from(allKnownCanonical).filter(canon => canon.includes("mubi.com"));
    const CAT_BATCH_SIZE = 4;
    let totalMubiFetched = 0;
    let totalMubiSkipped = 0;
    let mubiAnyOk = false;
    let mubiLastErr = "";

    for (let i = 0; i < catsToSync.length; i += CAT_BATCH_SIZE) {
      const catBatch = catsToSync.slice(i, i + CAT_BATCH_SIZE);
      const doneCats = Math.min(i + catBatch.length, catsToSync.length);
      phaseLabel.textContent = `MUBİ kategorileri taranıyor (${doneCats}/${catsToSync.length})...`;
      try {
        const batchData = await callRefreshBackend(
          backendUrl,
          [mubiColSrc.domain],
          [mubiColSrc.id],
          mubiKnownUrls,
          true,
          {
            populatedMubiCategories: Array.from(populatedMubiSet),
            mubiCategories: catBatch,
            ...(deletedNoImageExtra || {})
          }
        );
        if (batchData && Array.isArray(batchData.items) && batchData.items.length > 0) {
          newlyAddedCount += CinemagDB.mergeIncomingRecords(batchData.items, { persist: false });
          batchData.items.forEach(it => {
            if (it?.subCategory) populatedMubiSet.add(String(it.subCategory).trim());
          });
        }
        const match = Array.isArray(batchData?.sources)
          ? batchData.sources.find(s => s.id === mubiColSrc.id || s.domain === mubiColSrc.domain)
          : null;
        if (match && match.status === "ok") {
          mubiAnyOk = true;
          totalMubiFetched += Number(match.fetchedCount) || 0;
          totalMubiSkipped += Number(match.skippedCount) || 0;
          if (Array.isArray(match.emptyCategories) && match.emptyCategories.length > 0) {
            match.emptyCategories.forEach(c => CinemagDB.markMubiCategoryEmpty(c));
          }
        } else if (match?.error) {
          mubiLastErr = match.error;
        }
      } catch (err) {
        mubiLastErr = err?.message || "MUBİ kategorileri çekilemedi";
      }
    }

    completedSources += 1;
    setProgress(70, `MUBİ kategorileri tamamlandı (${catsToSync.length} kategori)`);

    if (mubiAnyOk) {
      succeededSources.push(mubiColSrc.domain);
      skippedExistingCount += totalMubiSkipped;
      if (mubiBadge) {
        mubiBadge.className = "sync-badge shrink-0 px-2 py-0.5 rounded bg-bg-elevated text-accent-emerald caption-5";
        mubiBadge.textContent =
          totalMubiFetched > 0 ? `+${totalMubiFetched} Yeni` : totalMubiSkipped > 0 ? "Güncel" : "Senkronize";
      }
    } else {
      failedSources.push({ domain: mubiColSrc.domain, name: mubiColSrc.name, reason: mubiLastErr || "Erişilemedi" });
      if (mubiBadge) {
        mubiBadge.className = "sync-badge shrink-0 px-2 py-0.5 rounded bg-bg-elevated text-accent-crimson caption-5";
        mubiBadge.textContent = "Erişilemedi";
        mubiBadge.title = mubiLastErr || "Erişilemedi";
      }
    }
  }

  // Stage 2: Paced dedicated Turkish translation pass (3-item sequential batches with 3-model quota fallback to eliminate 429 drops)
  const delayPause = ms => new Promise(res => setTimeout(res, ms));
  const pendingTranslation = CinemagDB.data.articles.filter(needsTurkishTranslation);
  totalForeignCount = pendingTranslation.length;

  const runTranslationPass = async (itemsList, batchSize, pauseMs, pctStart, pctSpan, labelPrefix) => {
    const batches = [];
    for (let i = 0; i < itemsList.length; i += batchSize) {
      batches.push(itemsList.slice(i, i + batchSize));
    }
    let done = 0;
    for (const batch of batches) {
      if (!translationEnabled) break;
      phaseLabel.textContent = `${labelPrefix} (${done}/${itemsList.length})...`;
      try {
        const trRes = await callTranslateItemsBackend(
          backendUrl,
          batch.map(a => ({
            id: a.id,
            type: a.type,
            title: a.title,
            synopsis: a.synopsis,
            summary: a.summary,
            content: String(a.content || a.synopsis || a.summary || "").slice(0, 1800),
            source: a.source,
            sourceUrl: a.sourceUrl
          }))
        );
        if (Array.isArray(trRes?.items)) {
          const applied = CinemagDB.applyTranslations(trRes.items, { persist: false });
          translatedCount += applied;
          if (trRes.translation?.model && !translationModel) {
            translationModel = trRes.translation.model;
          }
          if (trRes.translation?.enabled === false) {
            translationEnabled = false;
            translationDisabledReason = trRes.translation.reason || translationDisabledReason;
            break;
          }
        }
      } catch {
        // Continue so Stage 2b retry pass can pick up any failed item
      }
      done += batch.length;
      const pct = Math.min(99, Math.round(pctStart + (done / Math.max(1, itemsList.length)) * pctSpan));
      setProgress(pct, `${labelPrefix}: ${done}/${itemsList.length}`);
      if (pauseMs > 0 && done < itemsList.length) {
        await delayPause(pauseMs);
      }
    }
  };

  if (pendingTranslation.length > 0 && translationEnabled) {
    setProgress(72, "Yeni ve yabancı içerikler kontrollü hızda Türkçeye çevriliyor...");
    await runTranslationPass(pendingTranslation, 3, 150, 72, 23, "Türkçe çeviri yapılıyor");

    // Stage 2b: Automatic single-item retry pass for any item missed due to transient quota/timeout
    const stillPending = CinemagDB.data.articles.filter(needsTurkishTranslation).slice(0, 8);
    if (stillPending.length > 0 && translationEnabled) {
      setProgress(96, "Kalan içerikler tekil modda yeniden deneniyor...");
      await runTranslationPass(stillPending, 1, 250, 96, 3, "Eksik çeviriler tamamlanıyor");
    }
  }

  const elapsedSec = ((Date.now() - syncStartedAt) / 1000).toFixed(1);
  const completedAt = new Date().toISOString();
  CinemagDB.data.settings.lastSyncAt = completedAt;
  CinemagDB.data.sync_logs.unshift({
    syncId: `SYNC-${Date.now()}`,
    timestamp: completedAt,
    archivedCount,
    newlyAddedCount,
    succeededCount: succeededSources.length,
    failedCount: failedSources.length,
    failedSources: failedSources.map(f => f.domain),
    note:
      succeededSources.length > 0
        ? `${succeededSources.length}/${OFFICIAL_SOURCES.length} kaynak doğrulandı, ${newlyAddedCount} yeni içerik eklendi (${elapsedSec} sn).`
        : lastChunkError || "Canlı kaynaklara erişilemedi."
  });
  CinemagDB.save();

  setProgress(100, `Güncelleme ${elapsedSec} sn içinde tamamlandı.`);
  phaseLabel.textContent =
    succeededSources.length > 0
      ? `Senkronizasyon tamamlandı (${elapsedSec} sn).`
      : "Canlı kaynaklara erişilemedi.";
  closeBtn.classList.remove("hidden");

  const translationLineHtml =
    totalForeignCount > 0 || !translationEnabled
      ? translationEnabled
        ? `<p class="text-ink-secondary">Gemini Türkçe çeviri: <strong class="font-mono text-ink-primary">${translatedCount}/${totalForeignCount}</strong> yabancı içerik${translationModel ? ` <span class="font-mono caption-5">(${escapeHtml(translationModel)})</span>` : ""}</p>`
        : `<p class="text-accent-crimson caption-5">${escapeHtml(translationDisabledReason || "GEMINI_API_KEY tanımlı olmadığı için Türkçe çeviri atlandı.")}</p>`
      : "";

  finalReportEl.classList.remove("hidden");
  if (failedSources.length === 0) {
    finalReportEl.className = "p-4 rounded-xl border border-accent-emerald bg-bg-surface caption-4 space-y-2";
    finalReportEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="title-4 text-accent-emerald">Tüm kaynaklar başarıyla senkronize edildi.</p>
        <span class="font-mono caption-5 text-ink-secondary">Süre: ${elapsedSec} sn</span>
      </div>
      <p class="text-ink-primary">Yeni eklenen benzersiz içerik: <strong class="font-mono">${newlyAddedCount}</strong>${skippedExistingCount > 0 ? ` · Mevcut atlanan: <strong class="font-mono text-ink-secondary">${skippedExistingCount}</strong>` : ""}</p>
      ${translationLineHtml}
    `;
    showToast(`Güncelleme ${elapsedSec} sn içinde tamamlandı: ${newlyAddedCount} yeni içerik eklendi.`, "success");
  } else {
    const failedBreakdownHtml = failedSources.length
      ? `<p class="caption-5 text-ink-secondary">${failedSources
          .map(f => `${escapeHtml(f.domain)} (${escapeHtml(f.reason)})`)
          .join(" · ")}</p>`
      : "";
    finalReportEl.className = "p-4 rounded-xl border border-accent-gold bg-bg-surface caption-4 space-y-2";
    finalReportEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="title-4 text-accent-gold">Güncelleme Raporu · ${elapsedSec} sn</p>
        <span class="font-mono caption-5 text-ink-secondary">${formatDateTR(completedAt)}</span>
      </div>
      <p class="text-ink-primary">
        Senkronize kaynak: <strong class="font-mono">${succeededSources.length}</strong> ·
        Yeni içerik: <strong class="font-mono">${newlyAddedCount}</strong> ·
        ${skippedExistingCount > 0 ? `Mevcut atlanan: <strong class="font-mono">${skippedExistingCount}</strong> · ` : ""}
        Erişilemeyen: <strong class="font-mono text-accent-crimson">${failedSources.length}</strong>
      </p>
      ${failedBreakdownHtml}
      ${succeededSources.length === 0 && lastChunkError ? `<p class="caption-5 text-accent-crimson">${escapeHtml(lastChunkError)}</p>` : ""}
      ${translationLineHtml}
    `;
    showToast(
      `${succeededSources.length} kaynak ${elapsedSec} sn içinde doğrulandı, ${newlyAddedCount} yeni içerik eklendi.`,
      succeededSources.length > 0 ? "success" : "warning"
    );
  }

  AppState.isSyncing = false;
  updateHeaderStatus();
  renderNavigation();
  renderActiveView();
}

function closeRefreshModal() {
  if (AppState.isSyncing) return;
  const modal = document.getElementById("refresh-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

/* ==================== DETAIL, CONFIRM, LEGAL & AI MODALS ==================== */

function openArticleDetail(articleId) {
  const item = CinemagDB.data.articles.find(a => a.id === articleId);
  if (item) renderDetailModalContent(item, null);
}

function openArchiveDetail(archiveId) {
  const rec = CinemagDB.data.archive_records.find(r => r.archiveId === archiveId);
  if (rec) renderDetailModalContent(rec.payload, rec);
}

function renderDetailModalContent(item, archiveMeta) {
  const modal = document.getElementById("detail-modal");
  const badgesEl = document.getElementById("detail-modal-badges");
  const bodyEl = document.getElementById("detail-modal-body");
  const footerEl = document.getElementById("detail-modal-footer");
  if (!modal || !badgesEl || !bodyEl || !footerEl) return;

  badgesEl.innerHTML = `
    <span class="px-3 py-1 rounded-full bg-bg-warm border border-accent-crimson caption-4 text-ink-primary">
      ${escapeHtml(item.category)}
    </span>
    ${item.subCategory ? `<span class="px-3 py-1 rounded-full bg-bg-base border border-bg-elevated caption-4 text-accent-gold">${escapeHtml(item.subCategory)}</span>` : ""}
    ${archiveMeta
      ? `<span class="px-3 py-1 rounded-full bg-bg-elevated border border-accent-gold caption-4 font-mono text-accent-gold">${escapeHtml(archiveMeta.archiveId)} · ${escapeHtml(archiveMeta.version)}</span>`
      : ""
    }
  `;

  if (item.type === "mubi" || item.type === "anime") {
    const allFilmImages = Array.from(
      new Set([item.imageUrl, ...(Array.isArray(item.images) ? item.images : [])].filter(Boolean))
    );
    AppState.detailGalleryImages = allFilmImages;
    AppState.detailGalleryTitle = item.title || "";

    const visualHeaderHtml = item.imageUrl
      ? `
        <button type="button" data-open-lightbox="0" class="group relative block w-full overflow-hidden rounded-xl border border-bg-elevated bg-bg-surface text-left cursor-zoom-in">
          <img
            src="${escapeHtml(item.imageUrl)}"
            alt="${escapeHtml(item.title)}"
            referrerpolicy="no-referrer"
            onerror="this.closest('button').style.display='none'"
            class="max-h-[420px] w-full object-cover group-hover:scale-[1.01] transition-transform duration-300"
          />
          <span class="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-bg-base/90 border border-bg-elevated caption-5 text-ink-primary">
            Tam Ekran Görsel${allFilmImages.length > 1 ? ` · ${allFilmImages.length} Görsel` : ""}
          </span>
        </button>
      `
      : renderFilmPoster(item, false);

    const extraMeta = [item.duration, item.genres, item.rating ? `MUBİ ★ ${item.rating}/10` : ""]
      .filter(Boolean)
      .join(" · ");
    const richBody = String(item.content || "").trim();
    const showRichParagraphs = richBody && richBody.length > String(item.synopsis || "").length + 10;
    const bodySectionHtml = showRichParagraphs
      ? richBody.split(/\n{2,}/).filter(Boolean).map(p => `<p class="body-3 text-ink-primary leading-relaxed">${escapeHtml(p)}</p>`).join("")
      : `<p class="body-3 text-ink-primary">${escapeHtml(item.synopsis || item.summary)}</p>`;

    bodyEl.innerHTML = `
      ${visualHeaderHtml}
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="p-3 rounded-xl bg-bg-surface border border-bg-elevated">
          <span class="caption-5 text-ink-secondary uppercase block">Yönetmen</span>
          <strong class="title-4 text-ink-primary">${escapeHtml(item.director || "Bilinmiyor")}</strong>
        </div>
        <div class="p-3 rounded-xl bg-bg-surface border border-bg-elevated">
          <span class="caption-5 text-ink-secondary uppercase block">Yapım Yılı</span>
          <strong class="title-4 text-accent-gold font-mono">${escapeHtml(item.year || "-")}</strong>
        </div>
        <div class="p-3 rounded-xl bg-bg-surface border border-bg-elevated">
          <span class="caption-5 text-ink-secondary uppercase block">Yapım Ülkesi</span>
          <strong class="title-4 text-ink-primary">${escapeHtml(item.country || "-")}</strong>
        </div>
      </div>
      ${extraMeta
        ? `<div class="px-4 py-2.5 rounded-xl bg-bg-surface border border-bg-elevated caption-4 text-ink-secondary">${escapeHtml(extraMeta)}</div>`
        : ""
      }
      <div class="space-y-2">
        <h3 class="heading-6 text-ink-primary">Özgün Editöryel Özet</h3>
        ${bodySectionHtml}
      </div>
      ${item.awards || item.festivals
        ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            ${item.awards
              ? `<div class="p-4 rounded-xl bg-bg-surface border border-bg-elevated space-y-1">
                  <span class="caption-3 text-accent-gold uppercase tracking-wider">Kazandığı Ödüller</span>
                  <p class="body-6 text-ink-primary">${escapeHtml(item.awards)}</p>
                </div>`
              : ""
            }
            ${item.festivals
              ? `<div class="p-4 rounded-xl bg-bg-surface border border-bg-elevated space-y-1">
                  <span class="caption-3 text-accent-gold uppercase tracking-wider">Katıldığı Festivaller</span>
                  <p class="body-6 text-ink-primary">${escapeHtml(item.festivals)}</p>
                </div>`
              : ""
            }
          </div>`
        : ""
      }
      ${item.categoryConnection
        ? `<div class="p-4 rounded-xl bg-bg-warm border border-accent-crimson space-y-1">
              <span class="caption-3 text-accent-gold uppercase tracking-wider">Kategori / Koleksiyon Bağlantısı</span>
              <p class="body-6 text-ink-primary">${escapeHtml(item.categoryConnection)}</p>
            </div>`
        : ""
      }
    `;
  } else if (item.type === "fund") {
    bodyEl.innerHTML = `
      <div class="space-y-1">
        <h3 class="heading-4 text-ink-primary">${escapeHtml(item.title)}</h3>
        <p class="title-3 text-accent-gold">${escapeHtml(item.institution)}</p>
      </div>
      <div class="grid grid-cols-1 gap-3">
        ${[
        ["Programın Amacı", item.purpose],
        ["Desteklenen Proje Türleri", item.projectTypes],
        ["Başvuru Yapabilecek Kişi ve Kurumlar", item.eligibility],
        ["Başvuru Koşulları", item.conditions],
        ["Başvuru İçin Gerekli Belgeler", item.documents],
        ["Maddi Destek Miktarı", item.amount],
        ["Başvuru Başlangıç ve Bitiş Tarihleri", item.dates],
        ["Değerlendirme ve Seçim Süreci", item.evaluation],
        ["Sonuçların Açıklanma Tarihi", item.resultDate],
        ["Geçmiş Dönem Bilgileri", item.history]
      ]
        .map(
          ([label, val]) => `
          <div class="p-4 rounded-xl bg-bg-surface border border-bg-elevated">
            <span class="block caption-3 uppercase tracking-wider text-accent-gold mb-1">${label}</span>
            <p class="body-6 text-ink-primary">${escapeHtml(val)}</p>
          </div>
        `
        )
        .join("")}
      </div>
    `;
  } else {
    const fullBody = String(item.content || item.summary || item.synopsis || "").trim();
    const paragraphs = fullBody
      .split(/\n{2,}/)
      .map(p => p.trim())
      .filter(Boolean);
    const bodyHtml = paragraphs.length
      ? `<div class="space-y-4">${paragraphs.map(p => `<p class="body-3 text-ink-primary leading-relaxed">${escapeHtml(p)}</p>`).join("")}</div>`
      : `<p class="body-3 text-ink-secondary">İçerik özeti mevcut değil.</p>`;

    const allUniqueImages = Array.from(
      new Set([item.imageUrl, ...(Array.isArray(item.images) ? item.images : [])].filter(Boolean))
    );
    AppState.detailGalleryImages = allUniqueImages;
    AppState.detailGalleryTitle = item.title || "";

    const heroImageHtml = item.imageUrl
      ? `
        <button type="button" data-open-lightbox="0" class="group relative block w-full overflow-hidden rounded-xl border border-bg-elevated bg-bg-surface text-left cursor-zoom-in">
          <img
            src="${escapeHtml(item.imageUrl)}"
            alt="${escapeHtml(item.title)}"
            referrerpolicy="no-referrer"
            onerror="this.closest('button').style.display='none'"
            class="max-h-[420px] w-full object-cover group-hover:scale-[1.01] transition-transform duration-300"
          />
          <span class="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-bg-black/80 border border-bg-elevated caption-5 text-accent-gold opacity-90 group-hover:opacity-100 transition-opacity">
            Büyüt${allUniqueImages.length > 1 ? ` · Galeri (${allUniqueImages.length})` : ""}
          </span>
        </button>
      `
      : "";

    const ALLOWED_EMBED_PREFIXES = [
      "https://www.youtube.com/embed/",
      "https://www.youtube-nocookie.com/embed/",
      "https://player.vimeo.com/video/"
    ];
    const videos = Array.isArray(item.videos) ? item.videos : [];
    const videosHtml = videos.length
      ? `
        <div class="space-y-3 pt-2 border-t border-bg-elevated">
          <h4 class="caption-3 uppercase tracking-wider text-accent-gold">Videolar (${videos.length})</h4>
          <div class="grid grid-cols-1 gap-4">
            ${videos
              .map(v => {
                if (
                  v.type === "iframe" &&
                  v.embedUrl &&
                  ALLOWED_EMBED_PREFIXES.some(prefix => v.embedUrl.startsWith(prefix))
                ) {
                  return `
                    <div class="space-y-1.5">
                      <div class="aspect-video w-full overflow-hidden rounded-xl border border-bg-elevated bg-bg-black">
                        <iframe
                          src="${escapeHtml(v.embedUrl)}"
                          class="w-full h-full"
                          loading="lazy"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowfullscreen
                        ></iframe>
                      </div>
                      <a href="${escapeHtml(v.url || v.embedUrl)}" target="_blank" rel="noopener noreferrer" class="inline-block caption-5 text-accent-gold hover:underline">
                        Videoyu yeni sekmede aç ↗
                      </a>
                    </div>
                  `;
                }
                if (v.type === "video" && v.url) {
                  return `
                    <div class="space-y-1.5">
                      <video controls preload="metadata" class="w-full rounded-xl bg-black max-h-[400px] border border-bg-elevated">
                        <source src="${escapeHtml(v.url)}" />
                      </video>
                      <a href="${escapeHtml(v.url)}" target="_blank" rel="noopener noreferrer" class="inline-block caption-5 text-accent-gold hover:underline">
                        Videoyu yeni sekmede aç ↗
                      </a>
                    </div>
                  `;
                }
                return "";
              })
              .join("")}
          </div>
        </div>
      `
      : "";

    const allImages = Array.isArray(item.images) ? item.images : [];
    const galleryImages = allImages.length > 1 ? allImages.filter(u => u && u !== item.imageUrl) : [];
    const galleryHtml = galleryImages.length
      ? `
        <div class="space-y-3 pt-2 border-t border-bg-elevated">
          <h4 class="caption-3 uppercase tracking-wider text-accent-gold">Haber Görselleri (${galleryImages.length})</h4>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            ${galleryImages
              .map(imgUrl => {
                const idx = Math.max(0, allUniqueImages.indexOf(imgUrl));
                return `
                <button type="button" data-open-lightbox="${idx}" class="group relative block w-full overflow-hidden rounded-xl border border-bg-elevated bg-bg-surface hover:border-accent-gold transition-colors text-left cursor-zoom-in">
                  <img
                    src="${escapeHtml(imgUrl)}"
                    alt="${escapeHtml(item.title)}"
                    loading="lazy"
                    referrerpolicy="no-referrer"
                    onerror="this.closest('button').style.display='none'"
                    class="w-full h-48 object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </button>
              `;
              })
              .join("")}
          </div>
        </div>
      `
      : "";

    const inlineLinks = Array.isArray(item.links) ? item.links : [];
    const linksHtml = inlineLinks.length
      ? `
        <div class="p-4 rounded-xl bg-bg-surface border border-bg-elevated space-y-2.5">
          <h4 class="caption-3 uppercase tracking-wider text-accent-gold">İçerikteki Detay Bağlantıları (${inlineLinks.length})</h4>
          <div class="flex flex-wrap gap-2">
            ${inlineLinks
              .map(
                lnk => `
                <a
                  href="${escapeHtml(lnk.url)}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-bg-base hover:bg-bg-warm border border-bg-elevated hover:border-accent-gold caption-4 text-ink-primary hover:text-accent-gold transition-colors"
                >
                  <span class="truncate max-w-[260px]">${escapeHtml(lnk.text || lnk.url)}</span>
                  <span>↗</span>
                </a>
              `
              )
              .join("")}
          </div>
        </div>
      `
      : "";

    bodyEl.innerHTML = `
      <div class="space-y-2">
        <h3 class="heading-4 text-ink-primary">${escapeHtml(item.title)}</h3>
        ${item.originalTitle && item.originalTitle !== item.title ? `<p class="caption-4 text-ink-secondary">Orijinal Başlık: ${escapeHtml(item.originalTitle)}</p>` : ""}
        <div class="flex flex-wrap items-center gap-2 caption-4 text-ink-secondary">
          <span>Kaynak: <strong class="text-accent-gold">${escapeHtml(item.source || item.title)}</strong></span>
          <span>·</span>
          <span>${escapeHtml(item.publishDate || "")}</span>
          ${item.city ? `<span>· ${escapeHtml(item.city)}, ${escapeHtml(item.country)} (Kuruluş: ${escapeHtml(item.founded)})</span>` : ""}
        </div>
      </div>
      ${heroImageHtml}
      ${bodyHtml}
      ${videosHtml}
      ${galleryHtml}
      ${linksHtml}
    `;
  }

  const existingDraft = CinemagDB.getLatestInstagramDraftForItem(item.id);
  const existingIgPreviewHtml = existingDraft
    ? `
      <div class="p-4 rounded-xl bg-bg-surface border border-accent-gold space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="text-accent-gold">${iconSparkle("w-4 h-4")}</span>
            <span class="caption-3 uppercase tracking-wider text-accent-gold">Hazır Instagram Postu Önizlemesi</span>
          </div>
          <span class="font-mono caption-5 text-ink-secondary">${escapeHtml(existingDraft.format.toUpperCase())} · ${formatDateTR(existingDraft.createdAt)}</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
          <div class="sm:col-span-4 aspect-[4/5] rounded-lg bg-bg-warm border border-accent-gold p-3 flex flex-col justify-between">
            <span class="caption-5 tracking-[0.2em] text-accent-gold">CINEMAG</span>
            <div class="space-y-1.5 my-auto">
              <div class="w-6 h-0.5 bg-accent-crimson"></div>
              <p class="title-4 text-ink-primary line-clamp-3">${escapeHtml(existingDraft.instagram.coverTitle)}</p>
              <p class="caption-5 text-ink-secondary line-clamp-2">${escapeHtml(existingDraft.instagram.coverSubtitle)}</p>
            </div>
            <span class="caption-5 text-ink-secondary truncate">${escapeHtml(item.source || "CINEMAG")}</span>
          </div>

          <div class="sm:col-span-8 space-y-2.5">
            <p class="title-4 text-ink-primary">${escapeHtml(existingDraft.instagram.hook)}</p>
            <p class="body-6 text-ink-secondary whitespace-pre-line line-clamp-5">${escapeHtml(existingDraft.instagram.caption)}</p>
            <p class="caption-5 text-accent-gold line-clamp-2">${escapeHtml((existingDraft.instagram.hashtags || []).join(" "))}</p>
            <div class="flex flex-wrap items-center gap-2 pt-2">
              <button type="button" data-ig-copy-draft="${escapeHtml(existingDraft.draftId)}" class="btn-primary">Caption + Hashtag Kopyala</button>
              <button type="button" data-ig-download-draft-png="${escapeHtml(existingDraft.draftId)}" class="btn-ghost">1080×1350 PNG İndir</button>
              <button type="button" data-open-ig="${escapeHtml(item.id)}" ${archiveMeta ? `data-open-ig-archive="${escapeHtml(archiveMeta.archiveId)}"` : ""} data-close-detail class="btn-secondary">Stüdyoda Düzenle</button>
            </div>
          </div>
        </div>
      </div>
    `
    : "";

  bodyEl.innerHTML += existingIgPreviewHtml;

  footerEl.innerHTML = `
    <div class="flex items-center gap-3">
      ${item.sourceUrl
      ? `<a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer" class="btn-ghost">Resmî kaynağa git ↗</a>`
      : ""
    }
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        data-open-ig="${escapeHtml(item.id)}"
        ${archiveMeta ? `data-open-ig-archive="${escapeHtml(archiveMeta.archiveId)}"` : ""}
        data-close-detail
        class="btn-ghost"
      >
        ${iconSparkle("w-4 h-4")}
        <span>${existingDraft ? "IG Postunu Stüdyoda Aç" : "Instagram Postu Oluştur"}</span>
      </button>
      ${archiveMeta
      ? `<button type="button" data-restore-archive="${escapeHtml(archiveMeta.archiveId)}" data-close-detail class="inline-flex items-center justify-center py-2 px-3 min-h-[44px] rounded-lg bg-accent-emerald text-white button-sm">GERİ AL</button>`
      : `${CinemagDB.canWrite
          ? `<button type="button" data-delete-article="${escapeHtml(item.id)}" class="inline-flex items-center justify-center py-2 px-3 min-h-[44px] rounded-lg border border-accent-crimson/40 text-accent-crimson hover:bg-accent-crimson hover:text-white button-sm transition-colors">Sil</button>`
          : ""
        }<button type="button" data-archive-single="${escapeHtml(item.id)}" data-close-detail class="btn-secondary">Arşive At</button>`
    }
      <button type="button" data-close-detail class="btn-primary">Kapat</button>
    </div>
  `;

  modal.classList.remove("hidden");
  modal.classList.add("flex");
  applyReadOnlyGuards();
}

function closeDetailModal() {
  const modal = document.getElementById("detail-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function openLightbox(images, startIndex = 0, title = "") {
  const clean = Array.isArray(images) ? images.filter(Boolean) : [];
  if (!clean.length) return;
  AppState.lightboxImages = clean;
  AppState.lightboxIndex = Math.max(0, Math.min(Number(startIndex) || 0, clean.length - 1));
  AppState.lightboxTitle = title || "";

  const modal = document.getElementById("lightbox-modal");
  if (!modal) return;
  renderLightboxSlide();
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function renderLightboxSlide() {
  const images = AppState.lightboxImages || [];
  if (!images.length) return;
  const idx = AppState.lightboxIndex;
  const currentUrl = images[idx];

  const imgEl = document.getElementById("lightbox-img");
  const counterEl = document.getElementById("lightbox-counter");
  const titleEl = document.getElementById("lightbox-title");
  const rawLinkEl = document.getElementById("lightbox-open-raw");
  const prevBtn = document.getElementById("lightbox-prev");
  const nextBtn = document.getElementById("lightbox-next");
  const thumbsEl = document.getElementById("lightbox-thumbs");

  if (imgEl) {
    imgEl.src = currentUrl;
    imgEl.alt = AppState.lightboxTitle || `Görsel ${idx + 1}`;
  }
  if (counterEl) counterEl.textContent = `${idx + 1} / ${images.length}`;
  if (titleEl) titleEl.textContent = AppState.lightboxTitle || "";
  if (rawLinkEl) rawLinkEl.href = currentUrl;

  const hasMultiple = images.length > 1;
  if (prevBtn) prevBtn.classList.toggle("hidden", !hasMultiple);
  if (nextBtn) nextBtn.classList.toggle("hidden", !hasMultiple);
  if (thumbsEl) {
    thumbsEl.classList.toggle("hidden", !hasMultiple);
    thumbsEl.innerHTML = hasMultiple
      ? images
          .map(
            (u, i) => `
          <button
            type="button"
            data-lightbox-goto="${i}"
            class="shrink-0 w-16 h-12 rounded-lg overflow-hidden border-2 transition-all ${i === idx ? "border-accent-gold scale-105" : "border-bg-elevated opacity-60 hover:opacity-100"}"
          >
            <img src="${escapeHtml(u)}" alt="" referrerpolicy="no-referrer" onerror="this.closest('button').style.display='none'" class="w-full h-full object-cover" />
          </button>
        `
          )
          .join("")
      : "";
  }
}

function stepLightbox(delta) {
  const len = (AppState.lightboxImages || []).length;
  if (len <= 1) return;
  AppState.lightboxIndex = (AppState.lightboxIndex + delta + len) % len;
  renderLightboxSlide();
}

function closeLightbox() {
  const modal = document.getElementById("lightbox-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  const imgEl = document.getElementById("lightbox-img");
  if (imgEl) imgEl.src = "";
}

function openConfirmModal(title, message, onConfirm) {
  document.getElementById("confirm-modal-title").textContent = title;
  document.getElementById("confirm-modal-message").textContent = message;
  AppState.confirmCallback = onConfirm;
  const modal = document.getElementById("confirm-modal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  applyReadOnlyGuards();
}

function closeConfirmModal() {
  const modal = document.getElementById("confirm-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  AppState.confirmCallback = null;
}

function openLegalModal(type) {
  const content = LEGAL_CONTENT[type] || LEGAL_CONTENT.privacy;
  let modal = document.getElementById("legal-modal");
  if (!modal) {
    // Login screen fallback: create modal lazily
    const wrapper = document.createElement("div");
    wrapper.innerHTML = `
      <div id="legal-modal" class="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
        <div class="absolute inset-0 bg-bg-black/85 backdrop-blur-sm" data-close-legal></div>
        <div class="relative z-10 w-full max-w-lg bg-bg-base border border-bg-elevated rounded-2xl p-6 space-y-4">
          <h3 id="legal-modal-title" class="heading-6 text-ink-primary">${escapeHtml(content.title)}</h3>
          <p id="legal-modal-body" class="body-6 text-ink-secondary">${escapeHtml(content.body)}</p>
          <div class="flex justify-end pt-2">
            <button type="button" data-close-legal class="btn-primary">Anladım</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrapper.firstElementChild);
    return;
  }
  document.getElementById("legal-modal-title").textContent = content.title;
  document.getElementById("legal-modal-body").textContent = content.body;
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  applyReadOnlyGuards();
}

function closeLegalModal() {
  const modal = document.getElementById("legal-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function openAiModal() {
  if (!requireEditorRole("Gemini Editöryel Asistanı")) return;
  const modal = document.getElementById("ai-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  const input = document.getElementById("ai-prompt-input");
  if (input) input.focus();
}

function closeAiModal() {
  const modal = document.getElementById("ai-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

function formatFullInstagramCaption(ig) {
  const parts = [];
  if (ig.hook) parts.push(ig.hook);
  if (ig.caption) parts.push(ig.caption);
  if (ig.cta) parts.push(ig.cta);
  if (Array.isArray(ig.hashtags) && ig.hashtags.length) {
    parts.push(ig.hashtags.join(" "));
  }
  return parts.join("\n\n");
}

function copyTextToClipboard(text, successMsg) {
  navigator.clipboard
    .writeText(text)
    .then(() => showToast(successMsg, "success"))
    .catch(() => showToast("Panoya kopyalanamadı.", "error"));
}

function renderInstagramModalBody() {
  const body = document.getElementById("ig-modal-body");
  const draftsBtn = document.getElementById("ig-drafts-tab-btn");
  if (!body) return;

  const drafts = Array.isArray(CinemagDB.data.ig_drafts) ? CinemagDB.data.ig_drafts : [];
  if (draftsBtn) {
    draftsBtn.textContent = `Taslaklar (${drafts.length})`;
  }

  document.querySelectorAll(".ig-studio-tab").forEach(btn => {
    const active = btn.getAttribute("data-ig-tab") === AppState.igTab;
    btn.className = `ig-studio-tab px-3 py-1.5 rounded-lg caption-3 transition-colors duration-300 ${active
      ? "bg-accent-crimson text-white"
      : "bg-bg-elevated text-ink-secondary hover:text-ink-primary"
      }`;
  });

  if (AppState.igTab === "drafts") {
    body.innerHTML = renderInstagramDraftsView(drafts);
  } else {
    body.innerHTML = renderInstagramCreateView({
      sourceItem: AppState.igSourceItem,
      format: AppState.igFormat,
      tone: AppState.igTone,
      extraNote: AppState.igExtraNote,
      images: AppState.igImages,
      selectedImage: AppState.igSelectedImage,
      isLoading: AppState.igLoading,
      result: AppState.igResult,
      error: AppState.igError
    });

    const noteInput = document.getElementById("ig-extra-note");
    if (noteInput) {
      noteInput.addEventListener("input", e => {
        AppState.igExtraNote = e.target.value;
      });
    }

    const fileInput = document.getElementById("ig-manual-file");
    if (fileInput) {
      fileInput.addEventListener("change", e => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
          showToast("Lütfen geçerli bir görsel dosyası seçin.", "error");
          return;
        }
        if (file.size > 8 * 1024 * 1024) {
          showToast("Görsel dosyası en fazla 8 MB olabilir.", "error");
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || "");
          if (dataUrl) {
            AppState.igImages = Array.from(new Set([dataUrl, ...(AppState.igImages || [])]));
            AppState.igSelectedImage = dataUrl;
            renderInstagramModalBody();
            showToast("Manuel görsel kapak olarak eklendi.", "success");
          }
        };
        reader.readAsDataURL(file);
      });
    }

    const readyTextEl = document.getElementById("ig-ready-text");
    const charCountEl = document.getElementById("ig-char-count");
    if (readyTextEl && charCountEl) {
      readyTextEl.addEventListener("input", e => {
        charCountEl.textContent = `${e.target.value.length} / 2200 karakter`;
      });
    }
  }
}

function openInstagramStudio(articleId = "", archiveId = "") {
  if (!requireEditorRole("Instagram Stüdyosu")) return;
  const modal = document.getElementById("ig-modal");
  if (!modal) return;

  let found = null;
  if (archiveId) {
    const archRec = CinemagDB.data.archive_records.find(r => r.archiveId === archiveId);
    if (archRec) found = archRec.payload;
  }
  if (!found && articleId) {
    found = CinemagDB.data.articles.find(a => a.id === articleId) || null;
  }

  if (found) {
    AppState.igSourceItem = found;
    AppState.igError = "";
    const articleImgs = Array.from(
      new Set([found.imageUrl, ...(Array.isArray(found.images) ? found.images : [])].filter(Boolean))
    );
    const existing = CinemagDB.getLatestInstagramDraftForItem(found.id);
    if (existing) {
      AppState.igFormat = existing.format || "carousel";
      AppState.igTone = existing.tone || "editorial";
      AppState.igResult = { model: existing.model, instagram: existing.instagram };
      AppState.igImages = Array.from(
        new Set([existing.selectedImage, ...articleImgs].filter(Boolean))
      );
      AppState.igSelectedImage = existing.selectedImage || articleImgs[0] || "";
    } else {
      AppState.igResult = null;
      AppState.igImages = articleImgs;
      AppState.igSelectedImage = articleImgs[0] || "";
    }
  }
  AppState.igTab = "create";
  renderInstagramModalBody();
  modal.classList.remove("hidden");
  modal.classList.add("flex");
}

function closeInstagramStudio() {
  const modal = document.getElementById("ig-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}

async function handleGenerateInstagram() {
  if (!requireEditorRole("Instagram postu üretme")) return;
  if (AppState.igLoading) return;

  let itemPayload = AppState.igSourceItem;
  if (!itemPayload) {
    const customTitle = (document.getElementById("ig-custom-title")?.value || "").trim();
    const customText = (document.getElementById("ig-custom-text")?.value || "").trim();
    if (!customTitle && customText.length < 10) {
      AppState.igError = "Lütfen bir başlık veya en az 10 karakterlik haber/film metni girin.";
      renderInstagramModalBody();
      return;
    }
    itemPayload = {
      title: customTitle || "Sinema Gündemi",
      category: "Sinema Gündemi",
      summary: customText,
      source: "CINEMAG"
    };
  }

  AppState.igLoading = true;
  AppState.igError = "";
  renderInstagramModalBody();

  try {
    const result = await generateInstagramPost({
      item: itemPayload,
      format: AppState.igFormat,
      tone: AppState.igTone,
      extraNote: AppState.igExtraNote
    });
    AppState.igResult = result;
    // Automatically save draft so it immediately appears as preview in detail modals (active & archive)
    if (result?.instagram) {
      CinemagDB.saveInstagramDraft({
        sourceItem: itemPayload,
        format: AppState.igFormat,
        tone: AppState.igTone,
        model: result.model,
        instagram: result.instagram,
        selectedImage: AppState.igSelectedImage
      });
    }
  } catch (err) {
    AppState.igError = err?.message || "Instagram postu oluşturulamadı.";
  } finally {
    AppState.igLoading = false;
    renderInstagramModalBody();
  }
}

function buildCompactCatalogContext() {
  return CinemagDB.data.articles
    .slice(0, 75)
    .map(a => {
      if (a.type === "mubi" || a.type === "anime") {
        return `[${a.type.toUpperCase()}] ${a.title} (${a.year}) | Yönetmen: ${a.director} | Kategori: ${a.subCategory}`;
      }
      if (a.type === "fund") {
        return `[FON] ${a.title} | Kurum: ${a.institution} | Kapsam: ${a.scope}`;
      }
      return `[${a.category}] ${a.title}`;
    })
    .join("\n");
}

/* ==================== EVENT BINDINGS ==================== */

function renderHomeIgImagePreview() {
  const container = document.getElementById("home-ig-image-preview");
  if (!container) return;

  const imgs = Array.from(new Set((AppState.homeIgImages || []).filter(Boolean)));
  AppState.homeIgImages = imgs;
  if (imgs.length === 0) {
    AppState.homeIgSelectedImage = "";
    container.className = "hidden flex-wrap items-center gap-2";
    container.innerHTML = "";
    return;
  }

  if (!AppState.homeIgSelectedImage || !imgs.includes(AppState.homeIgSelectedImage)) {
    AppState.homeIgSelectedImage = imgs[0];
  }

  container.className = "flex flex-wrap items-center gap-2";
  container.innerHTML = `
    ${imgs
      .map(
        (imgUrl, idx) => `
      <button
        type="button"
        data-home-ig-select-image="${idx}"
        title="Kapak Görseli ${idx + 1}"
        class="relative w-12 h-12 rounded-lg overflow-hidden border-2 transition-all ${
          AppState.homeIgSelectedImage === imgUrl
            ? "border-accent-gold ring-2 ring-accent-gold/40 scale-[1.03]"
            : "border-bg-elevated opacity-75 hover:opacity-100"
        }"
      >
        <img
          src="${escapeHtml(imgUrl)}"
          alt="Seçilen görsel ${idx + 1}"
          referrerpolicy="no-referrer"
          onerror="this.closest('button').style.display='none'"
          class="w-full h-full object-cover"
        />
      </button>
    `
      )
      .join("")}
    <span class="caption-5 text-ink-secondary ml-1">${imgs.length} görsel seçili</span>
    <button
      type="button"
      data-home-ig-clear-images
      class="ml-auto caption-5 text-accent-crimson hover:underline"
    >
      Temizle
    </button>
  `;
}

function bindViewInputs() {
  renderHomeIgImagePreview();

  const homeIgFileInput = document.getElementById("home-ig-image-file");
  if (homeIgFileInput) {
    homeIgFileInput.addEventListener("change", async e => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;

      const added = [];
      for (const file of files) {
        if ((AppState.homeIgImages?.length || 0) + added.length >= 6) {
          showToast("En fazla 6 görsel ekleyebilirsiniz.", "warning");
          break;
        }
        if (!file.type.startsWith("image/")) {
          showToast(`Desteklenmeyen dosya türü: ${file.name}`, "error");
          continue;
        }
        if (file.size > 8 * 1024 * 1024) {
          showToast(`Görsel en fazla 8 MB olabilir: ${file.name}`, "error");
          continue;
        }
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("read_error"));
          reader.readAsDataURL(file);
        }).catch(() => "");
        if (dataUrl) added.push(dataUrl);
      }

      if (added.length > 0) {
        AppState.homeIgImages = Array.from(new Set([...added, ...(AppState.homeIgImages || [])])).slice(0, 6);
        AppState.homeIgSelectedImage = added[0];
        renderHomeIgImagePreview();
        showToast("Görsel kapak olarak eklendi.", "success");
      }
      e.target.value = "";
    });
  }

  const homeIgForm = document.getElementById("home-ig-form");
  if (homeIgForm) {
    homeIgForm.addEventListener("submit", async e => {
      e.preventDefault();
      if (!requireEditorRole("Instagram postu oluşturma")) return;

      const title = (document.getElementById("home-ig-title")?.value || "").trim();
      const text = (document.getElementById("home-ig-text")?.value || "").trim();
      const format = document.getElementById("home-ig-format")?.value || "carousel";
      const tone = document.getElementById("home-ig-tone")?.value || "editorial";
      const pendingUrl = (document.getElementById("home-ig-image-url")?.value || "").trim();

      if (!title && text.length < 10) {
        showToast("Lütfen bir başlık veya en az 10 karakterlik haber/film metni girin.", "warning");
        return;
      }

      let finalImages = Array.from(new Set((AppState.homeIgImages || []).filter(Boolean)));
      let finalSelected = AppState.homeIgSelectedImage || finalImages[0] || "";
      if (pendingUrl && /^https?:\/\/.+/i.test(pendingUrl)) {
        finalImages = Array.from(new Set([pendingUrl, ...finalImages])).slice(0, 6);
        finalSelected = pendingUrl;
      }

      AppState.igSourceItem = {
        id: `custom-${Date.now()}`,
        title: title || "Sinema Gündemi",
        category: "Sinema Gündemi",
        summary: text || title,
        imageUrl: finalSelected,
        images: finalImages
      };
      AppState.igImages = finalImages;
      AppState.igSelectedImage = finalSelected;
      AppState.igFormat = format;
      AppState.igTone = tone;
      AppState.igResult = null;
      AppState.igError = "";
      AppState.igTab = "create";

      const modal = document.getElementById("ig-modal");
      if (modal) {
        modal.classList.remove("hidden");
        modal.classList.add("flex");
      }
      await handleGenerateInstagram();
    });
  }

  const mubiSelect = document.getElementById("mubi-category-select");
  if (mubiSelect) {
    mubiSelect.addEventListener("change", e => {
      AppState.mubiCategory = e.target.value;
      AppState.mubiCatScrollToActive = true;
      AppState.pages.mubi = 1;
      renderActiveView();
    });
  }

  const mubiCatBar = document.getElementById("mubi-cat-bar");
  if (mubiCatBar) {
    const leftBtn = document.getElementById("mubi-cat-scroll-left");
    const rightBtn = document.getElementById("mubi-cat-scroll-right");

    const syncScrollArrows = () => {
      AppState.mubiCatScrollLeft = mubiCatBar.scrollLeft;
      const atStart = mubiCatBar.scrollLeft <= 2;
      const atEnd = mubiCatBar.scrollLeft + mubiCatBar.clientWidth >= mubiCatBar.scrollWidth - 2;
      if (leftBtn) {
        leftBtn.disabled = atStart;
        leftBtn.classList.toggle("opacity-35", atStart);
        leftBtn.classList.toggle("cursor-default", atStart);
      }
      if (rightBtn) {
        rightBtn.disabled = atEnd;
        rightBtn.classList.toggle("opacity-35", atEnd);
        rightBtn.classList.toggle("cursor-default", atEnd);
      }
    };

    mubiCatBar.style.scrollBehavior = "auto";
    mubiCatBar.scrollLeft = AppState.mubiCatScrollLeft || 0;
    mubiCatBar.style.scrollBehavior = "";
    syncScrollArrows();

    if (AppState.mubiCatScrollToActive) {
      AppState.mubiCatScrollToActive = false;
      const activeBtn = mubiCatBar.querySelector('[data-mubi-active="true"]');
      if (activeBtn) {
        activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    }

    mubiCatBar.addEventListener("scroll", syncScrollArrows, { passive: true });
    mubiCatBar.addEventListener(
      "wheel",
      e => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && mubiCatBar.scrollWidth > mubiCatBar.clientWidth) {
          e.preventDefault();
          mubiCatBar.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );

    let isDown = false;
    let startX = 0;
    let startScroll = 0;
    let moved = false;

    mubiCatBar.addEventListener("mousedown", e => {
      if (e.button !== 0) return;
      isDown = true;
      moved = false;
      startX = e.pageX - mubiCatBar.offsetLeft;
      startScroll = mubiCatBar.scrollLeft;
    });

    mubiCatBar.addEventListener("mousemove", e => {
      if (!isDown) return;
      const x = e.pageX - mubiCatBar.offsetLeft;
      const walk = x - startX;
      if (Math.abs(walk) > 6) {
        moved = true;
        mubiCatBar.dataset.dragging = "1";
        mubiCatBar.style.scrollBehavior = "auto";
        mubiCatBar.scrollLeft = startScroll - walk;
      }
    });

    const endDrag = () => {
      if (!isDown) return;
      isDown = false;
      mubiCatBar.style.scrollBehavior = "";
      if (moved) {
        setTimeout(() => {
          delete mubiCatBar.dataset.dragging;
        }, 60);
      }
    };
    mubiCatBar.addEventListener("mouseup", endDrag);
    mubiCatBar.addEventListener("mouseleave", endDrag);
  }

  function bindDebouncedSearch(selector, getStateKey, pageKeyMap) {
    const el = document.querySelector(selector);
    if (!el) return;
    const runSearch = debounce(e => {
      const key = typeof getStateKey === "function" ? getStateKey(e.target) : getStateKey;
      if (!key) return;
      const caretStart = e.target.selectionStart;
      const caretEnd = e.target.selectionEnd;
      AppState[key] = e.target.value;
      const pageKeys = typeof pageKeyMap === "function" ? pageKeyMap(key) : pageKeyMap;
      if (Array.isArray(pageKeys)) {
        pageKeys.forEach(pk => {
          AppState.pages[pk] = 1;
        });
      }
      renderActiveView();
      const restored = document.querySelector(selector);
      if (restored) {
        restored.focus();
        const pos = typeof caretStart === "number" ? caretStart : restored.value.length;
        const end = typeof caretEnd === "number" ? caretEnd : pos;
        restored.setSelectionRange(
          Math.min(pos, restored.value.length),
          Math.min(end, restored.value.length)
        );
      }
    }, 180);
    el.addEventListener("input", runSearch);
  }

  bindDebouncedSearch("#mubi-search-input", "mubiSearch", ["mubi"]);
  bindDebouncedSearch("#fund-search-input", "fundSearch", ["funds", "funds-news"]);
  bindDebouncedSearch("#anime-search-input", "animeSearch", ["anime"]);
  bindDebouncedSearch("[data-news-search]", el => el.getAttribute("data-news-search"), k =>
    k === "rtSearch" ? ["rt-news"] : ["fh-news"]
  );
  bindDebouncedSearch("#archive-search-input", "archiveSearch", ["archive"]);

  const archCat = document.getElementById("archive-category-select");
  if (archCat) {
    archCat.addEventListener("change", e => {
      AppState.archiveCategory = e.target.value;
      AppState.pages.archive = 1;
      renderActiveView();
    });
  }

  const archSort = document.getElementById("archive-sort-select");
  if (archSort) {
    archSort.addEventListener("change", e => {
      AppState.archiveSort = e.target.value;
      AppState.pages.archive = 1;
      renderActiveView();
    });
  }

  const importJsonInput = document.getElementById("db-import-json-file");
  if (importJsonInput) {
    importJsonInput.addEventListener("change", async e => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      if (!requireEditorRole("JSON yedek yükleme")) return;

      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const payload = parsed?.data?.articles ? parsed.data : parsed;
        if (!payload || !Array.isArray(payload.articles)) {
          showToast("Geçerli bir CINEMAG JSON yedek dosyası seçin.", "error");
          return;
        }

        if ((CinemagDB.data.articles || []).length === 0) {
          CinemagDB.data.articles = payload.articles;
          if (Array.isArray(payload.archive_records)) CinemagDB.data.archive_records = payload.archive_records;
          if (Array.isArray(payload.ig_drafts)) CinemagDB.data.ig_drafts = payload.ig_drafts;
          if (Array.isArray(payload.sync_logs)) CinemagDB.data.sync_logs = payload.sync_logs;
          if (Array.isArray(payload.restore_logs)) CinemagDB.data.restore_logs = payload.restore_logs;
          if (CinemagDB.data.settings?.explicitlyReset) delete CinemagDB.data.settings.explicitlyReset;
          CinemagDB.save();
          showToast(`${payload.articles.length} içerik JSON yedeğinden başarıyla yüklendi.`, "success");
        } else {
          const added = CinemagDB.mergeIncomingRecords(payload.articles);
          showToast(`Yedekten ${added} yeni içerik eklendi (Toplam: ${CinemagDB.data.articles.length}).`, "success");
        }

        updateHeaderStatus();
        renderNavigation();
        renderActiveView();
      } catch {
        showToast("JSON dosyası okunamadı veya geçersiz biçimde.", "error");
      }
    });
  }
}

function bindAppShellEvents() {
  const dSearch = document.getElementById("global-search-input");
  const mSearch = document.getElementById("mobile-search-input");
  const debouncedGlobalSearch = debounce(val => handleGlobalSearch(val), 160);
  if (dSearch) dSearch.addEventListener("input", e => debouncedGlobalSearch(e.target.value));
  if (mSearch) mSearch.addEventListener("input", e => debouncedGlobalSearch(e.target.value));

  const scrollTopBtn = document.getElementById("btn-scroll-top");
  if (scrollTopBtn) {
    let scrollTicking = false;
    const syncScrollTopVisibility = () => {
      scrollTicking = false;
      const show = window.scrollY > 300;
      scrollTopBtn.classList.toggle("opacity-0", !show);
      scrollTopBtn.classList.toggle("pointer-events-none", !show);
      scrollTopBtn.classList.toggle("translate-y-3", !show);
      scrollTopBtn.classList.toggle("opacity-100", show);
      scrollTopBtn.classList.toggle("translate-y-0", show);
    };
    window.addEventListener(
      "scroll",
      () => {
        if (!scrollTicking) {
          scrollTicking = true;
          requestAnimationFrame(syncScrollTopVisibility);
        }
      },
      { passive: true }
    );
    scrollTopBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    syncScrollTopVisibility();
  }

  const confirmOk = document.getElementById("confirm-modal-ok");
  if (confirmOk) {
    confirmOk.addEventListener("click", () => {
      if (typeof AppState.confirmCallback === "function") {
        AppState.confirmCallback();
      }
      closeConfirmModal();
    });
  }

  const lbModal = document.getElementById("lightbox-modal");
  if (lbModal) {
    let touchStartX = 0;
    let touchStartY = 0;
    lbModal.addEventListener(
      "touchstart",
      e => {
        if (e.touches && e.touches[0]) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        }
      },
      { passive: true }
    );
    lbModal.addEventListener(
      "touchend",
      e => {
        if (!e.changedTouches || !e.changedTouches[0]) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
          stepLightbox(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );
  }

  const aiForm = document.getElementById("ai-assist-form");
  if (aiForm) {
    aiForm.addEventListener("submit", async e => {
      e.preventDefault();
      const input = document.getElementById("ai-prompt-input");
      const respArea = document.getElementById("ai-response-area");
      const submitBtn = document.getElementById("btn-ai-submit");
      const prompt = (input?.value || "").trim();

      if (prompt.length < 3) {
        respArea.innerHTML = renderAiError("Lütfen en az 3 karakterlik bir soru veya istek yazın.");
        return;
      }

      submitBtn.disabled = true;
      respArea.innerHTML = renderAiSkeleton();

      try {
        const result = await askGeminiAssistant({
          prompt,
          mode: AppState.aiMode,
          catalogContext: buildCompactCatalogContext()
        });
        respArea.innerHTML = renderAiAnswer(result);
      } catch (err) {
        respArea.innerHTML = renderAiError(err?.message || "Gemini asistanı yanıt veremedi.");
      } finally {
        submitBtn.disabled = false;
      }
    });
  }
}

function handleExportJSON() {
  if (!requireEditorRole("Yedek indirme")) return;
  try {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJSONFile(CinemagDB.buildExportPayload(), `cinemag-yedek-${stamp}.json`);
    showToast("Yedek dosyası indirildi.", "success");
  } catch {
    showToast("Yedek oluşturulurken bir hata oluştu.", "error");
  }
}

/* ==================== LOGIN FLOW ==================== */

function mountLoginScreen(errorMessage = "", isSubmitting = false) {
  const root = document.getElementById("app-root");
  root.innerHTML = renderLoginScreen({
    allowDemo: AppState.allowDemo,
    geminiConfigured: AppState.geminiConfigured,
    errorMessage,
    isSubmitting
  });

  const form = document.getElementById("login-form");
  const emailInput = document.getElementById("login-email");
  const passInput = document.getElementById("login-password");
  const emailErr = document.getElementById("login-email-error");
  const passErr = document.getElementById("login-password-error");

  if (form) {
    form.addEventListener("submit", async e => {
      e.preventDefault();
      emailErr.classList.add("hidden");
      passErr.classList.add("hidden");

      const email = emailInput.value.trim();
      const password = passInput.value;
      let valid = true;

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        emailErr.textContent = "Lütfen geçerli bir e posta adresi girin.";
        emailErr.classList.remove("hidden");
        valid = false;
      }
      if (!password || password.length < 6) {
        passErr.textContent = "Şifre en az 6 karakter olmalıdır.";
        passErr.classList.remove("hidden");
        valid = false;
      }
      if (!valid) return;

      mountLoginScreen("", true);
      try {
        const res = await loginWithCredentials({ email, password });
        AppState.authenticated = true;
        AppState.user = res.user;
        await CinemagDB.loadFromServer(res.user?.role === "editor");
        renderAppShell();
      } catch (err) {
        mountLoginScreen(err?.message || "Giriş başarısız oldu.", false);
      }
    });
  }

  const demoBtn = document.getElementById("btn-demo-login");
  if (demoBtn) {
    demoBtn.addEventListener("click", async () => {
      mountLoginScreen("", true);
      try {
        const res = await loginAsDemo();
        AppState.authenticated = true;
        AppState.user = res.user;
        await CinemagDB.loadFromServer(false);
        renderAppShell();
      } catch (err) {
        mountLoginScreen(err?.message || "Misafir önizleme girişi başlatılamadı.", false);
      }
    });
  }
}

/* ==================== GLOBAL EVENT DELEGATION ==================== */

document.addEventListener("click", async e => {
  const openIgEarly = e.target.closest("[data-open-ig]");
  if (openIgEarly && AppState.authenticated) {
    e.stopPropagation();
    if (openIgEarly.hasAttribute("data-close-detail")) closeDetailModal();
    openInstagramStudio(
      openIgEarly.getAttribute("data-open-ig") || "",
      openIgEarly.getAttribute("data-open-ig-archive") || ""
    );
    return;
  }

  const deleteArticleEarly = e.target.closest("[data-delete-article]");
  if (deleteArticleEarly && AppState.authenticated) {
    e.stopPropagation();
    if (!requireEditorRole("İçerik silme")) return;
    const id = deleteArticleEarly.getAttribute("data-delete-article");
    const targetItem = CinemagDB.getArticleById(id);
    if (!targetItem) return;
    const confirmed = window.confirm(`"${targetItem.title}" içeriğini kalıcı olarak silmek istiyor musunuz?`);
    if (!confirmed) return;
    const removed = CinemagDB.deleteArticle(id);
    if (removed) {
      closeDetailModal();
      updateHeaderStatus();
      renderNavigation();
      renderActiveView();
      showToast(`"${removed.title}" kalıcı olarak silindi.`, "info");
    }
    return;
  }

  const stopEl = e.target.closest("[data-stop-prop]");
  if (stopEl) {
    e.stopPropagation();
    return;
  }

  const legalOpen = e.target.closest("[data-open-legal]");
  if (legalOpen) {
    openLegalModal(legalOpen.getAttribute("data-open-legal"));
    return;
  }
  if (e.target.closest("[data-close-legal]")) {
    closeLegalModal();
    return;
  }

  if (!AppState.authenticated) return;

  const navBtn = e.target.closest("[data-nav]");
  if (navBtn) {
    navigateTo(navBtn.getAttribute("data-nav"));
  }

  if (e.target.closest("[data-close-mobile]")) {
    toggleMobileMenu(false);
  }
  if (e.target.closest("[data-toggle-mobile]")) {
    toggleMobileMenu();
    return;
  }

  if (e.target.closest("[data-trigger-refresh]")) {
    triggerManualRefresh();
    return;
  }
  if (e.target.closest("[data-close-refresh]")) {
    closeRefreshModal();
    return;
  }

  if (e.target.closest("[data-export-json]")) {
    handleExportJSON();
    return;
  }

  if (e.target.closest("[data-logout]")) {
    await logoutSession();
    AppState.authenticated = false;
    AppState.user = null;
    mountLoginScreen();
    return;
  }

  if (e.target.closest("[data-clear-search]")) {
    clearGlobalSearch();
    return;
  }

  if (e.target.closest("[data-open-ai]")) {
    openAiModal();
    return;
  }
  if (e.target.closest("[data-close-ai]")) {
    closeAiModal();
    return;
  }

  if (e.target.closest("[data-close-ig]")) {
    closeInstagramStudio();
    return;
  }
  const igTabBtn = e.target.closest("[data-ig-tab]");
  if (igTabBtn) {
    AppState.igTab = igTabBtn.getAttribute("data-ig-tab");
    renderInstagramModalBody();
    return;
  }
  if (e.target.closest("[data-ig-clear-source]")) {
    AppState.igSourceItem = null;
    AppState.igResult = null;
    AppState.igError = "";
    AppState.igImages = [];
    AppState.igSelectedImage = "";
    renderInstagramModalBody();
    return;
  }
  if (e.target.closest("[data-home-ig-add-url]")) {
    const urlInput = document.getElementById("home-ig-image-url");
    const rawUrl = (urlInput?.value || "").trim();
    if (!/^https?:\/\/.+/i.test(rawUrl)) {
      showToast("Lütfen https:// ile başlayan geçerli bir görsel URL'si girin.", "error");
      return;
    }
    AppState.homeIgImages = Array.from(new Set([rawUrl, ...(AppState.homeIgImages || [])])).slice(0, 6);
    AppState.homeIgSelectedImage = rawUrl;
    if (urlInput) urlInput.value = "";
    renderHomeIgImagePreview();
    showToast("Görsel URL'si kapak olarak eklendi.", "success");
    return;
  }
  const homeSelectImgBtn = e.target.closest("[data-home-ig-select-image]");
  if (homeSelectImgBtn) {
    const idx = Number(homeSelectImgBtn.getAttribute("data-home-ig-select-image"));
    const imgs = AppState.homeIgImages || [];
    if (Number.isInteger(idx) && imgs[idx]) {
      AppState.homeIgSelectedImage = imgs[idx];
      renderHomeIgImagePreview();
    }
    return;
  }
  if (e.target.closest("[data-home-ig-clear-images]")) {
    AppState.homeIgImages = [];
    AppState.homeIgSelectedImage = "";
    renderHomeIgImagePreview();
    showToast("Seçili görseller temizlendi.", "info");
    return;
  }
  const igImgBtn = e.target.closest("[data-ig-select-image]");
  if (igImgBtn) {
    AppState.igSelectedImage = igImgBtn.getAttribute("data-ig-select-image") || "";
    renderInstagramModalBody();
    return;
  }
  if (e.target.closest("[data-ig-add-url]")) {
    const urlInput = document.getElementById("ig-manual-url");
    const rawUrl = (urlInput?.value || "").trim();
    if (!/^https?:\/\/.+/i.test(rawUrl)) {
      showToast("Lütfen https:// ile başlayan geçerli bir görsel URL'si girin.", "error");
      return;
    }
    AppState.igImages = Array.from(new Set([rawUrl, ...(AppState.igImages || [])]));
    AppState.igSelectedImage = rawUrl;
    renderInstagramModalBody();
    showToast("Görsel URL'si kapak olarak eklendi.", "success");
    return;
  }
  const igFmtBtn = e.target.closest("[data-ig-format]");
  if (igFmtBtn) {
    AppState.igFormat = igFmtBtn.getAttribute("data-ig-format");
    renderInstagramModalBody();
    return;
  }
  const igToneBtn = e.target.closest("[data-ig-tone]");
  if (igToneBtn) {
    AppState.igTone = igToneBtn.getAttribute("data-ig-tone");
    renderInstagramModalBody();
    return;
  }
  if (e.target.closest("[data-ig-generate]")) {
    handleGenerateInstagram();
    return;
  }
  if (e.target.closest("[data-ig-copy-full]") && AppState.igResult?.instagram) {
    const editedText = document.getElementById("ig-ready-text")?.value?.trim();
    copyTextToClipboard(
      editedText || formatFullInstagramCaption(AppState.igResult.instagram),
      "Paylaşım metni panoya kopyalandı."
    );
    return;
  }
  if (e.target.closest("[data-ig-copy-tags]") && AppState.igResult?.instagram) {
    copyTextToClipboard(
      AppState.igResult.instagram.hashtags.join(" "),
      "Hashtag seti panoya kopyalandı."
    );
    return;
  }
  if (e.target.closest("[data-ig-copy-slides]") && AppState.igResult?.instagram) {
    const slideText = AppState.igResult.instagram.slides
      .map((s, i) => `SLAYT ${i + 1}: ${s.title}\n${s.body}`)
      .join("\n\n");
    copyTextToClipboard(slideText, "Slayt metinleri panoya kopyalandı.");
    return;
  }
  if (e.target.closest("[data-ig-download-png]") && AppState.igResult?.instagram) {
    await downloadInstagramCoverPNG({
      coverTitle: AppState.igResult.instagram.coverTitle,
      coverSubtitle: AppState.igResult.instagram.coverSubtitle,
      category: AppState.igSourceItem?.category || "CINEMAG",
      source: AppState.igSourceItem?.source || "CINEMAG",
      format: AppState.igFormat,
      tone: AppState.igTone,
      imageUrl: AppState.igSelectedImage
    });
    showToast(
      `${AppState.igFormat === "reels" ? "1080×1920" : "1080×1350"} Instagram kapak görseli PNG olarak indirildi.`,
      "success"
    );
    return;
  }
  const slideDownloadBtn = e.target.closest("[data-ig-download-slide]");
  if (slideDownloadBtn && AppState.igResult?.instagram) {
    const idx = Number(slideDownloadBtn.getAttribute("data-ig-download-slide")) || 0;
    const slides = AppState.igResult.instagram.slides || [];
    const slide = slides[idx];
    if (slide) {
      const imgs = AppState.igImages || [];
      const slideImg = imgs.length > 0 ? imgs[idx % imgs.length] : AppState.igSelectedImage;
      await downloadInstagramCoverPNG({
        coverTitle: slide.title,
        coverSubtitle: slide.body,
        category: AppState.igSourceItem?.category || "CINEMAG",
        source: AppState.igSourceItem?.source || "CINEMAG",
        format: AppState.igFormat,
        tone: AppState.igTone,
        imageUrl: slideImg,
        slideLabel: `${String(idx + 1).padStart(2, "0")}/${String(slides.length).padStart(2, "0")}`
      });
      showToast(`Slayt ${idx + 1} PNG olarak indirildi.`, "success");
    }
    return;
  }
  if (e.target.closest("[data-ig-save-draft]") && AppState.igResult?.instagram) {
    CinemagDB.saveInstagramDraft({
      sourceItem: AppState.igSourceItem,
      format: AppState.igFormat,
      tone: AppState.igTone,
      model: AppState.igResult.model,
      instagram: AppState.igResult.instagram,
      selectedImage: AppState.igSelectedImage
    });
    renderInstagramModalBody();
    showToast("Instagram postu taslaklara kaydedildi.", "success");
    return;
  }
  const loadDraftBtn = e.target.closest("[data-ig-load-draft]");
  if (loadDraftBtn) {
    const id = loadDraftBtn.getAttribute("data-ig-load-draft");
    const draft = (CinemagDB.data.ig_drafts || []).find(d => d.draftId === id);
    if (draft) {
      AppState.igSourceItem = draft.sourceItem;
      AppState.igFormat = draft.format;
      AppState.igTone = draft.tone;
      AppState.igResult = { model: draft.model, instagram: draft.instagram };
      const draftImgs = Array.from(
        new Set(
          [
            draft.selectedImage,
            draft.sourceItem?.imageUrl,
            ...(Array.isArray(draft.sourceItem?.images) ? draft.sourceItem.images : [])
          ].filter(Boolean)
        )
      );
      AppState.igImages = draftImgs;
      AppState.igSelectedImage = draft.selectedImage || draftImgs[0] || "";
      AppState.igTab = "create";
      renderInstagramModalBody();
    }
    return;
  }
  const copyDraftBtn = e.target.closest("[data-ig-copy-draft]");
  if (copyDraftBtn) {
    if (!requireEditorRole("Instagram metni kopyalama")) return;
    const id = copyDraftBtn.getAttribute("data-ig-copy-draft");
    const draft = (CinemagDB.data.ig_drafts || []).find(d => d.draftId === id);
    if (draft) {
      copyTextToClipboard(
        formatFullInstagramCaption(draft.instagram),
        "Caption ve hashtagler panoya kopyalandı."
      );
    }
    return;
  }
  const downloadDraftPngBtn = e.target.closest("[data-ig-download-draft-png]");
  if (downloadDraftPngBtn) {
    if (!requireEditorRole("PNG kapak görseli indirme")) return;
    const id = downloadDraftPngBtn.getAttribute("data-ig-download-draft-png");
    const draft = (CinemagDB.data.ig_drafts || []).find(d => d.draftId === id);
    if (draft) {
      await downloadInstagramCoverPNG({
        coverTitle: draft.instagram.coverTitle,
        coverSubtitle: draft.instagram.coverSubtitle,
        category: draft.sourceItem?.category || "CINEMAG",
        source: draft.sourceItem?.source || "CINEMAG",
        format: draft.format || "carousel",
        tone: draft.tone || "editorial",
        imageUrl: draft.selectedImage || draft.sourceItem?.imageUrl || ""
      });
      showToast("Instagram kapak görseli PNG olarak indirildi.", "success");
    }
    return;
  }
  const delDraftBtn = e.target.closest("[data-ig-delete-draft]");
  if (delDraftBtn) {
    CinemagDB.deleteInstagramDraft(delDraftBtn.getAttribute("data-ig-delete-draft"));
    renderInstagramModalBody();
    showToast("Taslak silindi.", "info");
    return;
  }

  const aiModeBtn = e.target.closest("[data-ai-mode]");
  if (aiModeBtn) {
    AppState.aiMode = aiModeBtn.getAttribute("data-ai-mode");
    document.querySelectorAll(".ai-mode-btn").forEach(btn => {
      const active = btn.getAttribute("data-ai-mode") === AppState.aiMode;
      btn.className = `ai-mode-btn px-3 py-2 rounded-lg button-xsm border transition-colors duration-300 ${active
        ? "bg-accent-crimson border-accent-crimson text-white"
        : "bg-bg-surface border-bg-elevated text-ink-secondary hover:text-ink-primary"
        }`;
    });
    return;
  }

  const aiQuickBtn = e.target.closest("[data-ai-quick]");
  if (aiQuickBtn) {
    const input = document.getElementById("ai-prompt-input");
    if (input) {
      input.value = aiQuickBtn.getAttribute("data-ai-quick");
      input.focus();
    }
    return;
  }

  const pageBtn = e.target.closest("[data-page-key][data-page-num]");
  if (pageBtn && !pageBtn.disabled) {
    const key = pageBtn.getAttribute("data-page-key");
    const num = Number(pageBtn.getAttribute("data-page-num")) || 1;
    if (key) {
      AppState.pages[key] = num;
      renderActiveView();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    return;
  }

  const scrollMubiBtn = e.target.closest("[data-mubi-scroll]");
  if (scrollMubiBtn) {
    const bar = document.getElementById("mubi-cat-bar");
    const delta = Number(scrollMubiBtn.getAttribute("data-mubi-scroll")) || 360;
    if (bar) {
      bar.scrollBy({ left: delta, behavior: "smooth" });
    }
    return;
  }

  const mubiCatBtn = e.target.closest("[data-mubi-cat]");
  if (mubiCatBtn) {
    const bar = document.getElementById("mubi-cat-bar");
    if (bar?.dataset.dragging === "1") return;
    if (bar) AppState.mubiCatScrollLeft = bar.scrollLeft;
    AppState.mubiCategory = mubiCatBtn.getAttribute("data-mubi-cat");
    AppState.pages.mubi = 1;
    renderActiveView();
    return;
  }

  if (e.target.closest("[data-clear-mubi]")) {
    AppState.mubiCategory = "Tümü";
    AppState.mubiSearch = "";
    AppState.pages.mubi = 1;
    renderActiveView();
    return;
  }

  const festBtn = e.target.closest("[data-festival-filter]");
  if (festBtn) {
    const fKey = festBtn.getAttribute("data-festival-filter");
    AppState[fKey] = festBtn.getAttribute("data-festival-val");
    if (fKey === "intlFestivalFilter") {
      AppState.pages["intl-news"] = 1;
      AppState.pages["intl-festivals"] = 1;
    } else {
      AppState.pages["tr-news"] = 1;
      AppState.pages["tr-festivals"] = 1;
    }
    renderActiveView();
    return;
  }

  const fundScopeBtn = e.target.closest("[data-fund-scope]");
  if (fundScopeBtn) {
    AppState.fundScope = fundScopeBtn.getAttribute("data-fund-scope");
    AppState.pages.funds = 1;
    AppState.pages["funds-news"] = 1;
    renderActiveView();
    return;
  }

  const archSubBtn = e.target.closest("[data-archive-subtab]");
  if (archSubBtn) {
    AppState.archiveSubTab = archSubBtn.getAttribute("data-archive-subtab");
    renderActiveView();
    return;
  }

  const openArticleEl = e.target.closest("[data-open-article]");
  if (openArticleEl) {
    openArticleDetail(openArticleEl.getAttribute("data-open-article"));
    return;
  }

  const openArchiveEl = e.target.closest("[data-open-archive]");
  if (openArchiveEl) {
    openArchiveDetail(openArchiveEl.getAttribute("data-open-archive"));
    return;
  }

  const archiveSingleBtn = e.target.closest("[data-archive-single]");
  if (archiveSingleBtn) {
    if (!requireEditorRole("Arşive taşıma")) return;
    const rec = CinemagDB.archiveSingleRecord(archiveSingleBtn.getAttribute("data-archive-single"));
    if (rec) {
      closeDetailModal();
      updateHeaderStatus();
      renderNavigation();
      renderActiveView();
      showToast(`"${rec.title}" arşive taşındı.`, "success");
    }
    return;
  }

  const restoreBtn = e.target.closest("[data-restore-archive]");
  if (restoreBtn) {
    if (!requireEditorRole("Arşivden geri alma (GERİ AL)")) return;
    const rec = CinemagDB.restoreArchiveRecord(restoreBtn.getAttribute("data-restore-archive"));
    if (rec) {
      updateHeaderStatus();
      renderNavigation();
      renderActiveView();
      showToast(`"${rec.title}" (${rec.archiveId}) başarıyla "${rec.category}" kategorisine geri alındı.`, "success");
    }
  }

  const openLightboxBtn = e.target.closest("[data-open-lightbox]");
  if (openLightboxBtn) {
    const idx = Number(openLightboxBtn.getAttribute("data-open-lightbox")) || 0;
    openLightbox(AppState.detailGalleryImages, idx, AppState.detailGalleryTitle);
    return;
  }
  if (e.target.closest("[data-close-lightbox]")) {
    closeLightbox();
    return;
  }
  if (e.target.closest("[data-lightbox-prev]")) {
    stepLightbox(-1);
    return;
  }
  if (e.target.closest("[data-lightbox-next]")) {
    stepLightbox(1);
    return;
  }
  const gotoLightboxBtn = e.target.closest("[data-lightbox-goto]");
  if (gotoLightboxBtn) {
    const idx = Number(gotoLightboxBtn.getAttribute("data-lightbox-goto")) || 0;
    if (AppState.lightboxImages.length) {
      AppState.lightboxIndex = Math.max(0, Math.min(idx, AppState.lightboxImages.length - 1));
      renderLightboxSlide();
    }
    return;
  }

  if (e.target.closest("[data-close-detail]")) {
    closeDetailModal();
    return;
  }

  const delArchBtn = e.target.closest("[data-delete-archive]");
  if (delArchBtn) {
    if (!requireEditorRole("Arşiv kaydı silme")) return;
    const archId = delArchBtn.getAttribute("data-delete-archive");
    openConfirmModal(
      "Arşiv Kaydını Sil",
      `${archId} kimlikli arşiv kaydını kalıcı olarak silmek istiyor musunuz? Bu işlem geri alınamaz.`,
      () => {
        CinemagDB.deleteArchiveRecord(archId);
        updateHeaderStatus();
        renderNavigation();
        renderActiveView();
        showToast(`${archId} arşiv kaydı kullanıcı onayıyla silindi.`, "info");
      }
    );
    return;
  }

  if (e.target.closest("[data-reset-db]")) {
    if (!requireEditorRole("Veri tabanı sıfırlama")) return;
    openConfirmModal(
      "Yerel Veri Tabanını Sıfırla",
      "Tüm arşiv kayıtları, geri alma günlükleri ve özel ayarlar başlangıç durumuna döndürülecektir. Devam etmek istiyor musunuz?",
      () => {
        CinemagDB.resetDatabase();
        updateHeaderStatus();
        renderNavigation();
        renderActiveView();
        showToast("NSQL yerel veri tabanı başlangıç verileriyle sıfırlandı.", "info");
      }
    );
    return;
  }

  if (e.target.closest("[data-close-confirm]")) {
    closeConfirmModal();
    return;
  }

  if (e.target.closest("[data-save-backend]")) {
    if (!requireEditorRole("API bağlantı ayarı kaydetme")) return;
    const input = document.getElementById("backend-url-input");
    const val = (input?.value || "").trim();
    if (!val || (!val.startsWith("/") && !val.startsWith("http://") && !val.startsWith("https://"))) {
      showToast("Lütfen /api/refresh veya http(s):// ile başlayan geçerli bir adres girin.", "error");
      return;
    }
    CinemagDB.data.settings.backendUrl = val;
    CinemagDB.save();
    showToast("API bağlantı adresi NSQL ayarlarına kaydedildi.", "success");
  }
});

document.addEventListener("keydown", e => {
  const lbModal = document.getElementById("lightbox-modal");
  if (lbModal && !lbModal.classList.contains("hidden")) {
    if (e.key === "Escape") {
      closeLightbox();
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepLightbox(-1);
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      stepLightbox(1);
      return;
    }
  }

  if (e.key === "Escape") {
    closeDetailModal();
    closeConfirmModal();
    closeLegalModal();
    closeAiModal();
    closeInstagramStudio();
    toggleMobileMenu(false);
    if (!AppState.isSyncing) closeRefreshModal();
    return;
  }

  if ((e.key === "Enter" || e.key === " ") && document.activeElement?.hasAttribute("data-open-article")) {
    e.preventDefault();
    openArticleDetail(document.activeElement.getAttribute("data-open-article"));
  }
});

/* ==================== BOOTSTRAP (ZERO EXTERNAL CINEMA FETCHES) ==================== */

document.addEventListener("DOMContentLoaded", async () => {
  // 1. Load local NSQL database immediately with zero external cinema source requests
  CinemagDB.init();

  // 2. Verify signed server-side session cookie
  const session = await fetchSession();
  AppState.authenticated = session.authenticated;
  AppState.user = session.user;
  AppState.geminiConfigured = session.geminiConfigured;
  AppState.allowDemo = session.allowDemo;

  if (AppState.authenticated) {
    await CinemagDB.loadFromServer(AppState.user?.role === "editor");
    renderAppShell();
  } else {
    mountLoginScreen();
  }
});
