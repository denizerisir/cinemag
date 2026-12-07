import { getAuthenticatedUser, jsonResponse } from "./_lib/session.mjs";
import { getEnvValue } from "./_lib/env.mjs";

// Active Gemini models ordered for fastest reliable response with automatic fallback
const MODEL_NAMES = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-3-flash-preview",
  "gemini-flash-latest",
  "gemini-3.1-flash-lite",
  "gemini-2.5-pro"
];

const MAX_PROMPT_LENGTH = 3500;
const GEMINI_TIMEOUT_MS = 35000;

const SYSTEM_PROMPTS = {
  instagram: `Sen CINEMAG dergisinin kıdemli sinema editörü ve Instagram içerik direktörüsün.
Görevin: Verilen sinema haberini, filmi, festivali veya destek fonunu (İngilizce veya Türkçe olabilir) akıcı, prestijli, dergi kalitesinde Türkçe bir Instagram paylaşım paketine dönüştürmek.
Kurallar:
- Yabancı dildeki tüm başlık ve özetleri kusursuz Türkçe gazetecilik/sinema diliyle çevir ve uyarla.
- Gönderiyi sıfırdan hazırlanmış özgün bir Instagram paylaşımı gibi yaz; haberin alındığı site, dergi, ajans veya yayın kaynağının adını ve bağlantısını (örn. "Kaynak:", dergi/site adları) kapak başlığında, alt satırda, kancada, caption gövdesinde, slaytlarda veya hashtaglerde KESİNLİKLE geçirme.
- Yalnızca verilen kaynak bilgisine sadık kal; uydurma ödül, tarih, gişe rakamı veya isim ekleme.
- "devrim niteliğinde", "eşsiz", "büyüleyici bir başyapıt" gibi klişe dolgu sözlerden kaçın; net, sinema kültürüne hakim bir üslup kullan.
- Yanıtı YALNIZCA aşağıdaki geçerli JSON şemasında döndür, markdown kod bloğu veya ek açıklama yazma:
{
  "coverTitle": "Görsel kapak için kısa, çarpıcı Türkçe başlık (maksimum 8 kelime)",
  "coverSubtitle": "Görsel kapak alt satırı (yönetmen, yıl veya içerik özeti; yayın/kaynak sitesi adı YAZMA, maksimum 10 kelime)",
  "hook": "Instagram ilk satır kancası (maksimum 125 karakter)",
  "caption": "Paragraflara ayrılmış, sıfırdan yazılmış gibi özgün, akıcı ve profesyonel Türkçe Instagram gövde metni (kaynak adı veya linki olmadan)",
  "cta": "Kaydetme veya yorum teşvik eden sade etkileşim cümlesi",
  "hashtags": ["#cinemag", "#sinema", "... (8 ila 12 arası ilgili Türkçe ve uluslararası etiket)"],
  "slides": [
    { "title": "Slayt başlığı", "body": "Slayt gövde metni (kısa ve net)" }
  ],
  "visualBrief": "1080x1350 tasarım için kısa renk/kompozisyon notu"
}`,
  recommend:
    "Sen CINEMAG dergisinin baş küratörüsün. Kullanıcının sinema zevkine göre öncelikle sağlanan CINEMAG kataloğundaki doğrulanmış filmlerden 3 ila 5 film öner. Her öneride yönetmen, yıl ve neden izlenmesi gerektiğini özgün, sade ve doğal Türkçe ile açıkla. Uydurma ödül, tarih veya haber üretme.",
  analyze:
    "Sen CINEMAG sinema ve festival analistisin. Sorulan film, yönetmen, festival veya film destek fonu hakkında sinema tarihi, estetik dil ve başvuru/seçki bağlamında derinlikli, doğrulanabilir Türkçe analiz sun.",
  summarize:
    "Sen CINEMAG sinema muhabirisin. Yalnızca sana verilen doğrulanmış kaynak metnini esas alarak telife saygılı, özgün Türkçe bir gazetecilik özeti hazırla. Metinde bulunmayan hiçbir tarih, isim veya bilgi ekleme."
};

export async function callGeminiWithFallback({
  apiKey,
  systemInstruction,
  userText,
  expectJson = false,
  maxOutputTokens = 4096,
  timeoutMs = GEMINI_TIMEOUT_MS,
  maxAttempts = 6,
  deadlineAt = null
}) {
  const configuredModel = getEnvValue("GEMINI_MODEL", "gemini-3.5-flash-lite");
  const candidateModels = Array.from(
    new Set(configuredModel ? [configuredModel, ...MODEL_NAMES] : MODEL_NAMES)
  ).slice(0, Math.max(1, Number(maxAttempts) || 6));

  let lastErrorStatus = 502;
  let lastErrorMsg = "Gemini API sunucusuna bağlanılamadı.";

  for (const model of candidateModels) {
    let effectiveTimeout = timeoutMs;
    if (deadlineAt) {
      const remaining = deadlineAt - Date.now();
      if (remaining < 1200) break;
      effectiveTimeout = Math.min(timeoutMs, remaining);
    }

    const modelGenConfig = {
      temperature: expectJson ? 0.35 : 0.45,
      maxOutputTokens
    };
    if (expectJson) {
      modelGenConfig.responseMimeType = "application/json";
      if (model.includes("2.5-flash")) {
        modelGenConfig.thinkingConfig = { thinkingBudget: 0 };
      }
    }

    const requestBody = JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userText }]
        }
      ],
      generationConfig: modelGenConfig
    });

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), effectiveTimeout);

    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: requestBody,
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      const payload = await resp.json().catch(() => null);
      if (!resp.ok) {
        const apiMsg = payload?.error?.message || `HTTP ${resp.status}`;
        lastErrorStatus = resp.status === 429 ? 429 : 502;
        lastErrorMsg = `Gemini API yanıt vermedi (${apiMsg}).`;
        if (
          resp.status === 429 ||
          resp.status === 503 ||
          resp.status === 404 ||
          resp.status === 400
        ) {
          continue;
        }
        return { ok: false, status: lastErrorStatus, error: lastErrorMsg };
      }

      const text =
        payload?.candidates?.[0]?.content?.parts
          ?.map(p => p.text || "")
          .join("\n")
          .trim() || "";

      if (!text) {
        lastErrorMsg = "Gemini API boş yanıt döndürdü.";
        continue;
      }

      return { ok: true, text, model };
    } catch (err) {
      clearTimeout(timeoutId);
      const isTimeout = err?.name === "AbortError";
      lastErrorStatus = 504;
      lastErrorMsg = isTimeout
        ? "Gemini API isteği zaman aşımına uğradı."
        : "Gemini API sunucusuna bağlanılamadı.";
    }
  }

  return { ok: false, status: lastErrorStatus, error: lastErrorMsg };
}

function parseInstagramJson(rawText) {
  let cleaned = String(rawText || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  const parsed = JSON.parse(cleaned);
  return {
    coverTitle: String(parsed.coverTitle || "").trim(),
    coverSubtitle: String(parsed.coverSubtitle || "").trim(),
    hook: String(parsed.hook || "").trim(),
    caption: String(parsed.caption || "").trim(),
    cta: String(parsed.cta || "").trim(),
    hashtags: Array.isArray(parsed.hashtags)
      ? parsed.hashtags.map(h => String(h).trim()).filter(Boolean)
      : [],
    slides: Array.isArray(parsed.slides)
      ? parsed.slides.map(s => ({
          title: String(s?.title || "").trim(),
          body: String(s?.body || "").trim()
        }))
      : [],
    visualBrief: String(parsed.visualBrief || "").trim()
  };
}

export default async function handler(req) {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Yalnızca POST isteği desteklenir." }, 405);
  }

  const user = getAuthenticatedUser(req);
  if (!user) {
    return jsonResponse({ error: "Bu özellik için oturum açmanız gerekir." }, 401);
  }
  if (user.role !== "editor") {
    return jsonResponse(
      { error: "Misafir oturumu yalnızca önizleme yetkisine sahiptir. Gemini API işlemleri için editör hesabıyla giriş yapın." },
      403
    );
  }

  const apiKey = getEnvValue("GEMINI_API_KEY");
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          "Gemini API anahtarı yapılandırılmadı. .env veya Netlify ortam değişkenlerine GEMINI_API_KEY ekleyin."
      },
      503
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Geçersiz JSON istek gövdesi." }, 400);
  }

  const mode = ["instagram", "recommend", "analyze", "summarize"].includes(body?.mode)
    ? body.mode
    : "instagram";

  if (mode === "instagram") {
    const sourceItem = body?.item || {};
    const format = ["post", "carousel", "reels"].includes(body?.format) ? body.format : "carousel";
    const tone = ["editorial", "minimal", "engaging", "bulletin"].includes(body?.tone)
      ? body.tone
      : "editorial";
    const extraNote = String(body?.extraNote || "").trim().slice(0, 400);

    const formatGuide = {
      post: "FORMAT: Tekil 4:5 (1080x1350) Instagram dergi kapağı postu hazırla. coverTitle en fazla 7 kelime, coverSubtitle en fazla 10 kelime olsun. slides dizisinde yalnızca 1 kapak özeti bulunsun.",
      carousel: "FORMAT: 5 slaytlık 4:5 (1080x1350) Instagram Carousel (kaydırmalı dergi dosyası) hazırla. slides dizisinde TAM 5 slayt olsun: 1) Kapak/Giriş, 2) Arka Plan & Bağlam, 3) Öne Çıkan Detay, 4) Sinemasal Değerlendirme, 5) Özet & Kaydetme Çağrısı. Her slayt başlığı maks 6 kelime, gövdesi maks 28 kelime olsun.",
      reels: "FORMAT: 30-45 saniyelik 9:16 (1080x1920) Instagram Reels / Story videosu için dikey kapak + seslendirme/ekran metni hazırla. slides dizisinde sahne sahne TAM 4 akış kartı olsun: 1) 0-3 sn Kanca, 2) 3-12 sn Haber/Olay, 3) 12-28 sn Sinema Bağlamı, 4) 28-40 sn Kapanış & Etkileşim."
    }[format];

    const toneGuide = {
      editorial: "ÜSLUP (Editöryel Dergi): Cahiers du Cinéma, Sight & Sound ve CINEMAG çizgisinde; sinema tarihine ve estetiğine hakim, rafine, akıcı ve saygın dergi dili.",
      minimal: "ÜSLUP (Minimalist Afiş): Kısa, net, keskin cümleler; gereksiz sıfatlardan ve süslü dolgu ifadelerinden tamamen arınmış modern küratöryel dil.",
      engaging: "ÜSLUP (Etkileşim & Topluluk): Sinemaseverleri yoruma, tartışmaya ve gönderiyi kaydetmeye teşvik eden sıcak, dinamik ama nitelikli sinema topluluğu dili.",
      bulletin: "ÜSLUP (Haber Bülteni / Flaş): 5N1K ilkelerine sadık, objektif, hızlı okunan, festival ve sektör gündemini net aktaran profesyonel gazetecilik dili."
    }[tone];

    const rawBodyText = String(
      sourceItem.content || sourceItem.synopsis || sourceItem.summary || sourceItem.purpose || ""
    )
      .trim()
      .slice(0, 2200);

    const cleanCategoryMap = {
      "Rotten Tomatoes Haberleri": "Sinema Haberleri",
      "Film Hafızası Haberleri": "Sinema Gündemi",
      "MUBİ Film Önerileri": "Film Önerileri"
    };
    const cleanCategory =
      cleanCategoryMap[String(sourceItem.category || "").trim()] ||
      String(sourceItem.category || "").trim();
    const safeSubCategory =
      sourceItem.subCategory &&
      sourceItem.subCategory !== sourceItem.source &&
      sourceItem.type !== "news"
        ? sourceItem.subCategory
        : "";

    const sourceSummary = [
      sourceItem.title ? `Başlık: ${sourceItem.title}` : "",
      sourceItem.originalTitle ? `Orijinal Başlık: ${sourceItem.originalTitle}` : "",
      cleanCategory ? `Bölüm: ${cleanCategory}` : "",
      safeSubCategory ? `Alt Tür: ${safeSubCategory}` : "",
      sourceItem.director ? `Yönetmen: ${sourceItem.director}` : "",
      sourceItem.year ? `Yıl: ${sourceItem.year}` : "",
      sourceItem.country ? `Ülke: ${sourceItem.country}` : "",
      sourceItem.institution ? `Kurum: ${sourceItem.institution}` : "",
      rawBodyText ? `Konu Metni:\n${rawBodyText}` : "",
      sourceItem.awards ? `Ödüller: ${sourceItem.awards}` : "",
      sourceItem.festivals ? `Festivaller: ${sourceItem.festivals}` : "",
      extraNote ? `Editör Notu: ${extraNote}` : ""
    ]
      .filter(Boolean)
      .join("\n");

    if (!sourceSummary || sourceSummary.length < 10) {
      return jsonResponse({ error: "Instagram postu oluşturmak için içerik gereklidir." }, 400);
    }

    const userText = `${formatGuide}\n${toneGuide}\n\nİçerik Bilgisi:\n${sourceSummary}`;
    const result = await callGeminiWithFallback({
      apiKey,
      systemInstruction: SYSTEM_PROMPTS.instagram,
      userText,
      expectJson: true
    });

    if (!result.ok) {
      return jsonResponse({ error: result.error }, result.status);
    }

    try {
      const instagram = parseInstagramJson(result.text);
      return jsonResponse({
        mode: "instagram",
        format,
        tone,
        model: result.model,
        instagram,
        generatedAt: new Date().toISOString()
      });
    } catch {
      return jsonResponse(
        { error: "Gemini yanıtı yapılandırılmış Instagram formatına dönüştürülemedi. Lütfen tekrar deneyin." },
        502
      );
    }
  }

  const prompt = String(body?.prompt || "").trim();
  const catalogContext = String(body?.catalogContext || "").slice(0, 4500);

  if (prompt.length < 3) {
    return jsonResponse({ error: "Lütfen en az 3 karakterlik bir istek yazın." }, 400);
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return jsonResponse({ error: `İstek en fazla ${MAX_PROMPT_LENGTH} karakter olabilir.` }, 400);
  }

  const userText = catalogContext
    ? `Kullanıcı isteği:\n${prompt}\n\nCINEMAG Yerel Katalog Bağlamı:\n${catalogContext}`
    : prompt;

  const result = await callGeminiWithFallback({
    apiKey,
    systemInstruction: SYSTEM_PROMPTS[mode],
    userText,
    expectJson: false
  });

  if (!result.ok) {
    return jsonResponse({ error: result.error }, result.status);
  }

  return jsonResponse({
    answer: result.text,
    model: result.model,
    mode,
    generatedAt: new Date().toISOString()
  });
}
