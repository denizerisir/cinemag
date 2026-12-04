import { escapeHtml } from "../utils/helpers.js";
import { iconClose, iconSparkle } from "./icons.js";

export function renderAiModalShell(geminiConfigured) {
  return `
    <div id="ai-modal" class="fixed inset-0 z-50 hidden items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="ai-modal-title">
      <div class="absolute inset-0 bg-bg-black/85 backdrop-blur-sm" data-close-ai></div>
      <div class="relative z-10 w-full max-w-3xl max-h-[90vh] bg-bg-base border border-bg-elevated rounded-2xl flex flex-col overflow-hidden">
        <div class="flex items-center justify-between px-6 py-4 bg-bg-surface border-b border-bg-elevated gap-4">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-lg bg-bg-elevated border border-bg-muted flex items-center justify-center text-accent-gold">
              ${iconSparkle("w-5 h-5")}
            </div>
            <div>
              <h2 id="ai-modal-title" class="heading-6 text-ink-primary">Gemini Editöryel Asistanı</h2>
              <p class="caption-5 ${geminiConfigured ? "text-accent-emerald" : "text-accent-gold"}">
                ${geminiConfigured ? "Hazır" : "GEMINI_API_KEY bekleniyor"}
              </p>
            </div>
          </div>
          <button type="button" data-close-ai class="p-2 rounded-lg bg-bg-elevated hover:bg-bg-muted text-ink-secondary hover:text-ink-primary transition-colors duration-300" aria-label="Asistanı kapat">
            ${iconClose("w-5 h-5")}
          </button>
        </div>

        <div class="p-6 overflow-y-auto space-y-5 flex-1">
          <div class="flex flex-wrap gap-2" role="tablist" aria-label="Asistan modu">
            <button type="button" data-ai-mode="recommend" class="ai-mode-btn px-3 py-2 rounded-lg button-xsm border bg-accent-crimson border-accent-crimson text-white transition-colors duration-300">
              Film Önerisi
            </button>
            <button type="button" data-ai-mode="analyze" class="ai-mode-btn px-3 py-2 rounded-lg button-xsm border bg-bg-surface border-bg-elevated text-ink-secondary hover:text-ink-primary transition-colors duration-300">
              Yönetmen ve Fon Analizi
            </button>
          </div>

          <div class="flex flex-wrap gap-2">
            <button type="button" data-ai-quick="Yalnızlık, hafıza ve melankoli temalı 3 film öner." class="px-3 py-1.5 rounded-lg bg-bg-surface hover:bg-bg-elevated border border-bg-elevated caption-4 text-ink-secondary hover:text-ink-primary transition-colors duration-300">
              Hafıza ve melankoli
            </button>
            <button type="button" data-ai-quick="İlk uzun metraj projesi için hangi film destek fonlarına odaklanmalıyım?" class="px-3 py-1.5 rounded-lg bg-bg-surface hover:bg-bg-elevated border border-bg-elevated caption-4 text-ink-secondary hover:text-ink-primary transition-colors duration-300">
              İlk film fonları
            </button>
            <button type="button" data-ai-quick="Cannes Altın Palmiye kazanan filmlerden 3 tanesini estetik açıdan karşılaştır." class="px-3 py-1.5 rounded-lg bg-bg-surface hover:bg-bg-elevated border border-bg-elevated caption-4 text-ink-secondary hover:text-ink-primary transition-colors duration-300">
              Altın Palmiye karşılaştırması
            </button>
          </div>

          <form id="ai-assist-form" class="space-y-3">
            <textarea
              id="ai-prompt-input"
              rows="3"
              maxlength="2000"
              placeholder="Film, yönetmen, festival veya fon hakkında yazın..."
              class="w-full p-4 rounded-xl bg-bg-surface border border-bg-elevated focus:border-accent-gold body-6 text-ink-primary placeholder-ink-secondary focus:outline-none transition-colors duration-300"
            ></textarea>
            <div class="flex items-center justify-end">
              <button id="btn-ai-submit" type="submit" class="btn-primary">
                ${iconSparkle("w-4 h-4")}
                <span>Gönder</span>
              </button>
            </div>
          </form>

          <div id="ai-response-area" class="space-y-3"></div>
        </div>
      </div>
    </div>
  `;
}

export function renderAiSkeleton() {
  return `
    <div class="p-5 rounded-xl bg-bg-surface border border-bg-elevated space-y-3" aria-busy="true">
      <div class="h-4 w-1/3 rounded bg-bg-elevated skeleton-block"></div>
      <div class="h-3 w-full rounded bg-bg-elevated skeleton-block"></div>
      <div class="h-3 w-5/6 rounded bg-bg-elevated skeleton-block"></div>
      <div class="h-3 w-2/3 rounded bg-bg-elevated skeleton-block"></div>
    </div>
  `;
}

export function renderAiAnswer(data) {
  const paragraphs = String(data.answer || "")
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(Boolean);

  return `
    <div class="p-5 rounded-xl bg-bg-surface border border-accent-gold space-y-3">
      <div class="flex items-center justify-between gap-2 pb-2 border-b border-bg-elevated">
        <span class="caption-3 text-accent-gold uppercase tracking-wider">Gemini</span>
        <span class="font-mono caption-5 text-ink-secondary">${escapeHtml(data.model || "gemini")}</span>
      </div>
      <div class="space-y-3 body-6 text-ink-primary whitespace-pre-line">
        ${paragraphs.map(p => `<p>${escapeHtml(p)}</p>`).join("")}
      </div>
    </div>
  `;
}

export function renderAiError(message) {
  return `
    <div role="alert" class="p-4 rounded-xl bg-bg-surface border border-accent-crimson space-y-1">
      <p class="body-6 text-ink-primary">${escapeHtml(message)}</p>
    </div>
  `;
}
