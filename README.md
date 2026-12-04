# CINEMAG — Sinema Haberleri, Film Önerileri, Festival Gelişmeleri ve Dijital Arşiv Platformu

CINEMAG; uluslararası ve ulusal film festivallerini, film destek fonlarını, sinema dergilerini, **MUBİ Notebook**, **Rotten Tomatoes** ve **Film Hafızası** akışlarını tek merkezde toplayan, **Gemini API** destekli Instagram Stüdyosu ve **Firebase Realtime Database / Yerel SQLite** kalıcı arşiv altyapısına sahip, **Netlify** üzerinde doğrudan yayınlanabilir modern sinema portalıdır.

---

## Temel Özellikler

- **Rol Bazlı Güvenli Giriş (`auth-login`, `auth-me`, `auth-logout`):** HMAC-SHA256 imzalı `HttpOnly; SameSite=Lax` çerez tabanlı oturum yönetimi. Editör (`editor`) tüm yazma/senkronizasyon/AI işlemlerini yapar; Misafir (`viewer`) yalnızca salt-okunur önizleme görür.
- **32 Resmî ve Açık Kaynaktan Detaylı Tarama (`/api/refresh`):** MUBİ Notebook, MUBİ Türkiye Koleksiyonları, IndieWire, Variety, Deadline, The Hollywood Reporter, The Film Stage, Berlinale, Venedik (La Biennale), Oscars, Sundance, San Sebastián, Torino, Montreal, İKSV, Antalya Altın Portakal, Ankara, Adana Altın Koza, TRT 12 Punto, World Cinema Fund (WCF), Cahiers du Cinéma, Altyazı, Beyazperde, Play Tuşu Sinema, Anime News Network, Rotten Tomatoes ve Film Hafızası dâhil 32 kaynağın RSS, koleksiyon JSON ve **detay sayfalarına** inerek tam gövde metni, kapak/galeri görselleri, YouTube/Vimeo video gömüleri ve metin içi bağlantıları çeker.
- **Otomatik Türkçe Çeviri ve Editöryel Asistan (`ai-assist.mjs`):** Yabancı dildeki haber başlıklarını ve tam metinlerini Gemini API ile gazetecilik Türkçesine çevirir. Instagram Stüdyosu üzerinden 4:5 kapak tasarımı (1080×1350 PNG), hook, caption ve hashtag paketi üretir.
- **Popup Görsel Lightbox Slider:** Haber detayında kapak görseline veya galeri resimlerine tıklandığında klavye (`←`, `→`, `Esc`) ve dokunmatik kaydırma destekli tam ekran galeri açılır.
- **Çift Yedekli Kalıcı Veri Tabanı (`/api/db`):**
  - **Netlify Canlı Ortamda:** Birincil depo **Netlify Blobs** (`.data/cinemag.json` anahtarı). İsteğe bağlı bulut yedeği etkinleştirildiğinde her kayıt eşzamanlı olarak **Firebase Realtime Database** (`/data/cinemag.json`) üzerine de yedeklenir; Blobs boş/erişilemez olursa otomatik olarak bu yedekten okunup Blobs yeniden doldurulur.
  - **Yerelde:** Birincil depo Node.js yerleşik `node:sqlite` (`.data/cinemag.db`, WAL modu), yedek olarak her kayıtta `.data/cinemag.json` dosyası da güncellenir *(Firebase tanımlıysa oraya da yansıtılır)*.
- **Arşiv, `GERİ AL` ve JSON Yedekleme:** Sürüm takipli (`v1`, `v2`…) arşivleme, tek tıkla aktif listeye geri yükleme (`GERİ AL`) ve tüm veri tabanını `.json` olarak indirme desteği.

---

## Proje Klasör Yapısı

```text
cinemag/
├── index.html                        # Vite giriş HTML dosyası
├── netlify.toml                      # Build, API redirect kuralları ve CSP güvenlik başlıkları
├── vite.config.js                    # Yerel geliştirmede Netlify Functions (/api/*) eklentisi
├── tailwind.config.js                # Tailwind CSS tema ve renk jetonları
├── postcss.config.js                 # PostCSS yapılandırması
├── package.json                      # Bağımlılıklar ve npm komutları
├── public/                           # Statik dosyalar (favicon.svg, robots.txt, sitemap.xml)
├── netlify/functions/                # Sunucusuz (Serverless) API uç noktaları
│   ├── _lib/
│   │   ├── env.mjs                   # Sunucu yapılandırma okuyucu
│   │   ├── firebase.mjs              # Firebase Realtime DB REST + RS256 OAuth2 (sıfır SDK bağımlılığı)
│   │   ├── session.mjs               # HMAC-SHA256 çerez oturum yönetimi
│   │   └── sqlite.mjs                # Yerel node:sqlite (.data/cinemag.db) adaptörü
│   ├── ai-assist.mjs                 # Gemini API editöryel asistan & Instagram içerik üretici
│   ├── auth-login.mjs                # POST /api/auth/login
│   ├── auth-logout.mjs               # POST /api/auth/logout
│   ├── auth-me.mjs                   # GET  /api/auth/me
│   ├── db.mjs                        # GET / PUT / POST /api/db (Firebase / SQLite / Blobs)
│   ├── image-proxy.mjs               # GET  /api/image-proxy (CORS-güvenli görsel proxy)
│   └── refresh.mjs                   # POST /api/refresh (canlı RSS & detay sayfa tarayıcısı)
└── src/                              # Ön yüz (Vite + Vanilla ES Modules + Tailwind)
    ├── main.js                       # Uygulama yaşam döngüsü, modallar, lightbox slider ve olaylar
    ├── views/views.js                # Tüm sayfa görünümleri ve kart bileşenleri
    ├── db/cinemagDB.js               # Tarayıcı önbelleği + /api/db eşitleme yöneticisi
    ├── services/api.js               # Sunucu API istemcisi
    ├── data/constants.js             # Kaynaklar, kategoriler ve depolama anahtarı
    ├── components/                   # aiModal, icons, instagramModal, loginView, poster
    ├── styles/main.css               # Özel tipografi ve Tailwind katmanları
    └── utils/helpers.js              # Kaçış, tarih biçimlendirme, debounce, toast ve JSON indirme
```

---

## Veri Tabanı Mimarisi (`/api/db`)

### Depolama Önceliği ve Yedekleme ([db.mjs](netlify/functions/db.mjs))
- **Netlify Canlı Ortamda:**
  1. **Birincil (İlk Seçenek):** **Netlify Blobs** — `cinemag-db` deposunda `.data/cinemag.json` anahtarı.
  2. **Otomatik Yedek:** Bulut yedeği etkinleştirildiyse her yazma işlemi **Firebase Realtime Database** (`/data/cinemag.json`) düğümüne de yansıtılır *(Firebase anahtar kuralları `.` karakterine izin vermediği için `/data/cinemag.json` yolunda saklanır)*. Okuma sırasında Blobs boşsa veya hata verirse Firebase yedeği devreye girer.
- **Yerel Geliştirmede:**
  1. **Birincil:** Node.js `node:sqlite` — `.data/cinemag.db`.
  2. **Otomatik Yedek:** Her kayıtta `.data/cinemag.json` dosyası da güncellenir *(bulut yedeği etkinse eşzamanlı olarak yansıtılır)*.

### Yerel SQLite Tablo Yapısı ([sqlite.mjs](netlify/functions/_lib/sqlite.mjs))
| Tablo | Açıklama | Birincil Anahtar |
|---|---|---|
| `articles` | Aktif haberler, festival/fon/MUBİ kayıtları, tam metin, görsel/video/link JSON verisi | `id` |
| `archive_records` | Sürüm takipli (`v1`, `v2`…) arşiv kopyaları | `archive_id` |
| `ig_drafts` | Gemini ile oluşturulan Instagram taslak paketleri | `draft_id` |
| `sync_logs` | Manuel `YENİLE` işlem günlükleri | `sync_id` |
| `restore_logs` | Arşivden `GERİ AL` işlem günlükleri | `restore_id` |
| `app_meta` | `settings`, `updatedAt`, `updatedBy` meta bilgileri | `key` |

---

## Yerel Kurulum ve Çalıştırma

1. **Gereksinimler:** Node.js `v22.5+` önerilir (`node:sqlite` yerleşik modülü için gereklidir; proje `v24.x` ile doğrulanmıştır).
2. **Bağımlılıkları yükleyin:**
   ```bash
   npm install
   ```
   *(Yerel çalışma için `.data/cinemag.db` SQLite dosyası otomatik oluşturulur; harici servis anahtarları yerel yapılandırma ve sunucu paneli üzerinden özel olarak yönetilir.)*
3. **Geliştirme sunucusunu başlatın:**
   ```bash
   npm run dev
   ```
   Vite eklentisi (`/api/*`) tüm Netlify Functions uç noktalarını doğrudan yerel sunucuda çalıştırır. Tarayıcıda `http://localhost:5173` adresini açın.
4. **Üretim derlemesi ve yerel önizleme:**
   ```bash
   npm run build
   npm run preview
   ```

---

## Netlify Üzerinde Yayınlama Rehberi (Adım Adım)

### 1. Firebase Realtime Database Yedeği (Ücretsiz Spark Plan)
Netlify canlı ortamında **ilk seçenek daima Netlify Blobs (`.data/cinemag.json`)** olarak çalışır. İsteğe bağlı olarak `locked mode` (`.read: false`, `.write: false`) ile yapılandırılmış bir **Firebase Realtime Database** örneği eşleştirildiğinde her kayıt eşzamanlı olarak `/data/cinemag.json` düğümüne yedeklenir ve olası bir Blobs kesintisinde otomatik yedek okuma devreye girer.

### 2. Netlify Build & Redirect Ayarları (`netlify.toml`)
Proje kökündeki [netlify.toml](netlify.toml) Netlify tarafından otomatik algılanır:
- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **Functions directory:** `netlify/functions` (`esbuild` bundler — Firebase adaptörü saf Node.js `node:crypto` + `fetch` kullandığı için ek native bağımlılık gerektirmez)
- **API Yönlendirmeleri:** `/api/auth/login`, `/api/auth/me`, `/api/auth/logout`, `/api/ai/assist`, `/api/image-proxy`, `/api/refresh`, `/api/db` → `/.netlify/functions/*`
- **Güvenlik Başlıkları (CSP):** Dış kaynak haber görselleri (`img-src 'self' data: https:`), HTML5 videolar (`media-src 'self' https:`) ve YouTube/Vimeo gömüleri (`frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com`) için yapılandırılmıştır.

### 3. Deploy ve Fonksiyon Süresi Notları
- **Deploy:** GitHub deponuzu Netlify'a bağlayıp **Deploy site** ile yayına alın (veya `npx netlify-cli deploy --prod`).
- **Canlı Yenileme Süresi (`YENİLE`):** Ücretsiz/Standart Netlify Functions istek süresi sınırı (genellikle 10–26 sn) nedeniyle `refresh.mjs` Netlify ortamını algıladığında kaynak başına tarama limitini otomatik olarak `3` detay / `3` RSS seviyesinde tutar.

---

## Bilinen Kısıtlar ve Sorun Giderme

- **Açık Sinema Basını RSS Akışları:** Sıkı WAF/bot koruması (`HTTP 403/202`) uygulayan festival siteleri yerine doğrudan açık RSS sunan *IndieWire (Film)*, *Variety (Film)*, *Deadline (Film)*, *The Hollywood Reporter (Film)* ve *The Film Stage* akışları kullanılmaktadır. Bazı kurum siteleri zaman zaman geçici WAF uygulayabilir; uygulama bu durumları açıkça raporlar ve kesinlikle uydurma içerik üretmez.
- **Dropbox / Windows `vite.config.js.timestamp-*.mjs` veya `EPERM` uyarısı:** Proje Dropbox senkronize edilen bir klasördeyse Vite'ın geçici config dosyaları veya `dist/assets` klasörü anlık olarak kilitlenebilir. `.gitignore` içinde `*.timestamp-*.mjs` hariç tutulmuştur.
