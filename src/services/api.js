export async function fetchSession() {
  try {
    const resp = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "same-origin"
    });
    const data = await resp.json().catch(() => ({}));
    return {
      ok: resp.ok,
      authenticated: Boolean(resp.ok && data.authenticated),
      user: data.user || null,
      geminiConfigured: Boolean(data.geminiConfigured),
      allowDemo: data.allowDemo !== false
    };
  } catch {
    return {
      ok: false,
      authenticated: false,
      user: null,
      geminiConfigured: false,
      allowDemo: true
    };
  }
}

export async function loginWithCredentials({ email, password }) {
  const resp = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "credentials", email, password })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || "Giriş işlemi başarısız oldu.");
  }
  return data;
}

export async function loginAsDemo() {
  const resp = await fetch("/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "demo" })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || "Misafir önizleme girişi başlatılamadı.");
  }
  return data;
}

export async function logoutSession() {
  await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "same-origin"
  }).catch(() => {});
}

export async function askGeminiAssistant({ prompt, mode, catalogContext }) {
  const resp = await fetch("/api/ai/assist", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, mode, catalogContext })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || "Gemini asistanı yanıt veremedi.");
  }
  return data;
}

export async function generateInstagramPost({ item, format, tone, extraNote }) {
  const resp = await fetch("/api/ai/assist", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "instagram", item, format, tone, extraNote })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || "Instagram postu oluşturulamadı.");
  }
  return data;
}

export async function fetchSharedDB() {
  const resp = await fetch("/api/db", {
    method: "GET",
    credentials: "same-origin"
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || "Kalıcı veri tabanı okunamadı.");
  }
  return data;
}

export async function saveSharedDB(dbData) {
  const resp = await fetch("/api/db", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: dbData })
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || "Kalıcı veri tabanı kaydedilemedi.");
  }
  return data;
}

export async function callRefreshBackend(backendUrl, sourceDomains, sourceIds = null, knownUrls = null, skipTranslate = false, extraPayload = null) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  try {
    const resp = await fetch(backendUrl, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        trigger: "manual_yenile_button",
        ...(Array.isArray(sourceIds) && sourceIds.length > 0 ? { sourceIds } : {}),
        ...(Array.isArray(knownUrls) && knownUrls.length > 0 ? { knownUrls } : {}),
        ...(skipTranslate ? { skipTranslate: true } : {}),
        ...(extraPayload && typeof extraPayload === "object" ? extraPayload : {}),
        sources: sourceDomains
      }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      throw new Error(errData.error || `Backend HTTP ${resp.status} hatası döndürdü`);
    }

    const json = await resp.json();
    if (!json || (!Array.isArray(json.items) && !Array.isArray(json.sources))) {
      throw new Error("Backend geçersiz veri şeması döndürdü");
    }
    return json;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err?.name === "AbortError") {
      throw new Error("Backend zaman aşımına uğradı");
    }
    throw err;
  }
}

export async function callTranslateItemsBackend(backendUrl, items) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 25000);
  try {
    const resp = await fetch(backendUrl, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        trigger: "translate_items",
        items
      }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      throw new Error(errData.error || `Çeviri HTTP ${resp.status} hatası`);
    }
    return await resp.json();
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

export async function callFetchMubiCategory(backendUrl, category) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(backendUrl || "/api/refresh", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        trigger: "fetch_mubi_category",
        category
      }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || `MUBİ kategori verisi alınamadı (HTTP ${resp.status})`);
    }
    return data;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err?.name === "AbortError") {
      throw new Error("MUBİ kategori isteği zaman aşımına uğradı.");
    }
    throw err;
  }
}
