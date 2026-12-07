import { escapeHtml } from "../utils/helpers.js";
import { iconLock, iconSparkle } from "./icons.js";

export function renderLoginScreen({ allowDemo = true, geminiConfigured = false, errorMessage = "", isSubmitting = false }) {
  const currentYear = new Date().getFullYear();
  return `
    <div class="min-h-screen bg-bg-black flex flex-col justify-between p-4 sm:p-8">
      <header class="max-w-6xl w-full mx-auto flex items-center justify-between py-2">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-lg bg-bg-surface border border-bg-elevated flex items-center justify-center font-mono caption-3 text-accent-gold">
            CM
          </div>
          <div>
            <span class="title-3 tracking-[0.22em] text-ink-primary block">CINEMAG</span>
            <span class="caption-5 text-accent-gold uppercase tracking-widest">Sinema · Festival · Arşiv</span>
          </div>
        </div>
      </header>

      <main id="app-main" class="max-w-6xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <!-- Editorial Intro Column -->
        <section class="lg:col-span-7 space-y-6">
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-bg-surface border border-bg-elevated caption-3 text-accent-gold">
            ${iconSparkle("w-3.5 h-3.5")}
            <span>Doğrulanmış Sinema Arşivi ve Editöryel Platform</span>
          </div>

          <h1 class="heading-1 max-w-[680px]">
            <span class="login-hero-line hero-heading-gradient" style="animation-delay: 60ms">Dünya sineması, festivaller</span><br />
            <span class="login-hero-line hero-heading-gradient" style="animation-delay: 220ms">ve yapım fonları tek çatı</span><br />
            <span class="login-hero-line hero-heading-gradient" style="animation-delay: 380ms">altında.</span>
          </h1>

          <p class="body-3 text-ink-secondary max-w-[680px]">
            CINEMAG; uluslararası ve ulusal film festivallerini, film seçkilerini, destek fonlarını ve sinema haberlerini tek çatı altında toplar. Oturum açarak arşive, güncelleme merkezine ve Instagram içerik stüdyosuna erişin.
          </p>
        </section>

        <!-- Login Form Card -->
        <section class="lg:col-span-5">
          <div class="p-6 sm:p-8 rounded-2xl bg-bg-base border border-bg-elevated space-y-6">
            <div class="space-y-2">
              <div class="w-10 h-10 rounded-lg bg-bg-surface border border-bg-elevated flex items-center justify-center text-accent-gold">
                ${iconLock("w-5 h-5")}
              </div>
              <h2 class="heading-5 text-ink-primary">Editöryel Platform Girişi</h2>
              <p class="body-6 text-ink-secondary">
                Editör hesabınızla giriş yaparak tüm arşiv, senkronizasyon ve Gemini araçlarına erişin.
              </p>
            </div>

            ${errorMessage
      ? `<div role="alert" class="p-3 rounded-lg bg-bg-surface border border-accent-crimson caption-4 text-ink-primary">
                    ${escapeHtml(errorMessage)}
                  </div>`
      : ""
    }

            <form id="login-form" class="space-y-4" novalidate>
              <div class="space-y-2">
                <label for="login-email" class="title-4 text-ink-primary block">E posta adresi</label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autocomplete="email"
                  required
                  placeholder="E-posta adresiniz"
                  class="w-full min-h-[48px] px-4 py-3 rounded-lg bg-bg-surface border border-bg-elevated focus:border-accent-gold body-6 text-ink-primary placeholder-ink-secondary focus:outline-none transition-colors duration-300"
                />
                <p id="login-email-error" class="hidden caption-4 text-accent-crimson"></p>
              </div>

              <div class="space-y-2">
                <label for="login-password" class="title-4 text-ink-primary block">Şifre</label>
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  autocomplete="current-password"
                  required
                  minlength="6"
                  placeholder="En az 6 karakter"
                  class="w-full min-h-[48px] px-4 py-3 rounded-lg bg-bg-surface border border-bg-elevated focus:border-accent-gold body-6 text-ink-primary placeholder-ink-secondary focus:outline-none transition-colors duration-300"
                />
                <p id="login-password-error" class="hidden caption-4 text-accent-crimson"></p>
              </div>

              <button
                id="btn-login-submit"
                type="submit"
                ${isSubmitting ? "disabled" : ""}
                class="w-full min-h-[48px] btn-primary button-md disabled:opacity-60"
              >
                ${isSubmitting ? "Oturum doğrulanıyor..." : "Giriş yap"}
              </button>
            </form>

            ${allowDemo
      ? `
                  <div class="pt-4 border-t border-bg-elevated space-y-2">
                    <button
                      id="btn-demo-login"
                      type="button"
                      ${isSubmitting ? "disabled" : ""}
                      class="w-full min-h-[48px] btn-secondary button-sm disabled:opacity-60"
                    >
                      Misafir olarak önizle
                    </button>
                    <p class="caption-5 text-ink-secondary text-center">
                      Misafir oturumunda yalnızca içerikleri gezebilirsiniz; güncelleme, arşiv, yedekleme ve Gemini işlemleri kapalıdır.
                    </p>
                  </div>
                `
      : ""
    }
          </div>
        </section>
      </main>

      <footer class="max-w-6xl w-full mx-auto pt-6 border-t border-bg-elevated flex flex-col sm:flex-row items-center justify-between gap-3 caption-5 text-ink-secondary">
        <span>© ${currentYear} CINEMAG</span>
        <div class="flex items-center gap-4">
          <button type="button" data-open-legal="privacy" class="hover:text-ink-primary transition-colors duration-300">Gizlilik Politikası</button>
          <button type="button" data-open-legal="terms" class="hover:text-ink-primary transition-colors duration-300">Kullanım Koşulları</button>
        </div>
      </footer>
    </div>
  `;
}
