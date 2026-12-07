import { escapeHtml } from "../utils/helpers.js";

/**
 * Editorial SVG/CSS film poster renderer.
 * Zero broken image URLs, strictly flat dark backgrounds, zero italics.
 */
export function renderFilmPoster(film, compact = false) {
  const heightClass = compact ? "h-44" : "h-56 sm:h-60";

  return `
    <div class="relative ${heightClass} w-full rounded-xl overflow-hidden bg-bg-surface border border-bg-elevated flex flex-col justify-between p-5 select-none">
      <svg class="absolute -right-8 -top-8 w-40 h-40 opacity-25 pointer-events-none" viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <circle cx="60" cy="60" r="52" stroke="#B65432" stroke-width="1.2" stroke-dasharray="4 4"/>
        <circle cx="60" cy="60" r="34" stroke="#8B6926" stroke-width="0.9"/>
        <line x1="60" y1="8" x2="60" y2="112" stroke="#8B6926" stroke-width="0.6"/>
        <line x1="8" y1="60" x2="112" y2="60" stroke="#8B6926" stroke-width="0.6"/>
      </svg>

      <div class="relative z-10 flex items-center justify-between gap-2">
        <span class="px-2.5 py-1 rounded-full bg-bg-base border border-bg-elevated caption-3 uppercase tracking-wider text-accent-crimson truncate max-w-[75%]">
          ${escapeHtml(film.rank ? `#${film.rank} · ANİME` : film.subCategory)}
        </span>
        <span class="font-mono caption-3 text-accent-gold">${escapeHtml(film.year)}</span>
      </div>

      <div class="relative z-10 my-auto py-2">
        <div class="w-8 h-0.5 mb-2.5 bg-accent-crimson"></div>
        <h3 class="heading-4 text-ink-primary line-clamp-2">
          ${escapeHtml(film.title)}
        </h3>
        <p class="caption-4 text-ink-secondary mt-1 truncate">
          ${escapeHtml(film.originalTitle)}
        </p>
      </div>

      <div class="relative z-10 flex items-center justify-between caption-4 text-ink-primary pt-2 border-t border-bg-elevated">
        <span class="truncate font-medium">${escapeHtml(film.director)}</span>
        <span class="text-ink-secondary truncate ml-2 max-w-[45%] text-right">${escapeHtml(film.country)}</span>
      </div>
    </div>
  `;
}
