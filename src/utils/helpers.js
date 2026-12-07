export function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatDateTR(isoString) {
  if (!isoString) return "Henüz güncellenmedi";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return String(isoString);
    return new Intl.DateTimeFormat("tr-TR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(d);
  } catch {
    return String(isoString);
  }
}

export function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const borderColors = {
    success: "border-accent-emerald",
    error: "border-accent-crimson",
    warning: "border-accent-gold",
    info: "border-bg-muted"
  };
  const dotColors = {
    success: "bg-accent-emerald",
    error: "bg-accent-crimson",
    warning: "bg-accent-gold",
    info: "bg-ink-secondary"
  };

  const toast = document.createElement("div");
  toast.setAttribute("role", "status");
  toast.className = `pointer-events-auto flex items-start gap-3 p-4 rounded-xl bg-bg-surface border ${
    borderColors[type] || borderColors.info
  } caption-4 text-ink-primary transition-all duration-300 ease-editorial`;
  toast.innerHTML = `
    <span class="w-2 h-2 rounded-full mt-1 shrink-0 ${dotColors[type] || dotColors.info}"></span>
    <span class="flex-1">${escapeHtml(message)}</span>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("opacity-0", "translate-y-2");
    setTimeout(() => toast.remove(), 320);
  }, 4500);
}

export function downloadJSONFile(payload, filename) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Scroll Reveal via IntersectionObserver
 * Disconnects previous observer to avoid leaks across view renders.
 */
let activeRevealObserver = null;

export function initScrollReveals() {
  if (activeRevealObserver) {
    activeRevealObserver.disconnect();
    activeRevealObserver = null;
  }

  const nodes = document.querySelectorAll(".reveal-section");
  if (!nodes.length) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || typeof IntersectionObserver === "undefined") {
    nodes.forEach(el => el.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1, rootMargin: "0px 0px -32px 0px" }
  );

  activeRevealObserver = observer;
  nodes.forEach(el => observer.observe(el));
}

export function debounce(fn, delay = 180) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}
