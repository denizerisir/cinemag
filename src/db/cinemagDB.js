import { DB_STORAGE_KEY } from "../data/constants.js";
import { fetchSharedDB, saveSharedDB } from "../services/api.js";

function buildEmptyDB() {
  return {
    articles: [],
    archive_records: [],
    sync_logs: [],
    restore_logs: [],
    ig_drafts: [],
    settings: {
      backendUrl: "/api/refresh",
      lastSyncAt: null,
      autoUpdateDisabled: true,
      emptyMubiCategories: [],
      deletedNoImageUrls: [],
      deletedUrls: []
    }
  };
}

export function normalizeCanonicalUrl(rawUrl) {
  if (!rawUrl) return "";
  try {
    const parsed = new URL(String(rawUrl).trim());
    parsed.hash = "";
    for (const k of [...parsed.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref|cmp|source)/i.test(k)) {
        parsed.searchParams.delete(k);
      }
    }
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    const pathname = parsed.pathname.replace(/\/+$/, "");
    const qs = parsed.searchParams.toString();
    return `${host}${pathname}${qs ? `?${qs}` : ""}`;
  } catch {
    return String(rawUrl || "").trim().toLowerCase().replace(/\/+$/, "");
  }
}

function hasValidImageUrl(item) {
  if (!item) return false;
  if (typeof item.imageUrl === "string" && /^https?:\/\//i.test(item.imageUrl.trim())) {
    return true;
  }
  return Array.isArray(item.images) && item.images.some(u => typeof u === "string" && /^https?:\/\//i.test(u.trim()));
}

function normalizeTitleKey(category, title) {
  const cleanTitle = String(title || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
  if (!cleanTitle) return "";
  return `${String(category || "").trim().toLowerCase()}::${cleanTitle}`;
}

function mergeUniqueStrings(a = [], b = [], limit = 8) {
  return Array.from(new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].filter(Boolean))).slice(
    0,
    limit
  );
}

function mergeUniqueBy(a = [], b = [], getKey, limit = 12) {
  const map = new Map();
  for (const item of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    const k = item ? getKey(item) : "";
    if (k && !map.has(k)) map.set(k, item);
  }
  return Array.from(map.values()).slice(0, limit);
}

export function mergeDuplicateRecord(existing, incoming) {
  if (!existing) return incoming;
  if (!incoming) return existing;

  let changed = false;
  const exTranslated = Boolean(existing.translatedByGemini);
  const inTranslated = Boolean(incoming.translatedByGemini);
  const incomingLen = String(incoming.content || incoming.summary || "").length;
  const existingLen = String(existing.content || existing.summary || "").length;

  // CRITICAL: Never let an untranslated incoming article overwrite an existing Gemini Turkish translation
  if (inTranslated && !exTranslated) {
    existing.originalTitle = existing.originalTitle || incoming.originalTitle || existing.title;
    existing.title = incoming.title || existing.title;
    existing.content = incoming.content || existing.content;
    existing.summary = incoming.summary || existing.summary;
    if (existing.type === "mubi" || existing.type === "anime") {
      existing.synopsis = incoming.synopsis || incoming.content || existing.synopsis;
    }
    existing.publishDate = incoming.publishDate || existing.publishDate;
    existing.translatedByGemini = true;
    changed = true;
  } else if (exTranslated === inTranslated && incomingLen > existingLen) {
    existing.content = incoming.content || existing.content;
    existing.summary = incoming.summary || existing.summary;
    existing.title = incoming.title || existing.title;
    if (existing.type === "mubi" || existing.type === "anime") {
      existing.synopsis = incoming.synopsis || incoming.content || existing.synopsis;
    }
    existing.publishDate = incoming.publishDate || existing.publishDate;
    changed = true;
  }

  if (!existing.originalTitle && incoming.originalTitle) {
    existing.originalTitle = incoming.originalTitle;
    changed = true;
  }

  const mergedImages = mergeUniqueStrings(existing.images, incoming.images, 8);
  const mergedVideos = mergeUniqueBy(existing.videos, incoming.videos, v => v.embedUrl || v.url, 4);
  const mergedLinks = mergeUniqueBy(existing.links, incoming.links, l => l.url, 12);

  if (mergedImages.length > (existing.images?.length || 0)) {
    existing.images = mergedImages;
    changed = true;
  }
  if (!existing.imageUrl && (incoming.imageUrl || mergedImages[0])) {
    existing.imageUrl = incoming.imageUrl || mergedImages[0];
    changed = true;
  }
  if (mergedVideos.length > (existing.videos?.length || 0)) {
    existing.videos = mergedVideos;
    changed = true;
  }
  if (mergedLinks.length > (existing.links?.length || 0)) {
    existing.links = mergedLinks;
    changed = true;
  }

  return changed;
}

export function deduplicateArticles(articles) {
  if (!Array.isArray(articles)) return [];
  const result = [];
  const byId = new Map();
  const byUrl = new Map();
  const byTitleKey = new Map();
  const byOrigKey = new Map();

  for (const raw of articles) {
    if (!raw || !raw.title) continue;
    const item = { ...raw };
    const urlKey = item.sourceUrl ? normalizeCanonicalUrl(item.sourceUrl) : "";
    const titleScope = item.type === "mubi" ? `${item.category}::${item.subCategory || ""}` : item.category;
    const titleKey = normalizeTitleKey(titleScope, item.title);
    const origKey = item.originalTitle ? normalizeTitleKey(titleScope, item.originalTitle) : "";

    const existing =
      (item.id && byId.get(item.id)) ||
      (item.type === "news" && urlKey && byUrl.get(urlKey)) ||
      (titleKey && byTitleKey.get(titleKey)) ||
      (origKey && byOrigKey.get(origKey)) ||
      null;

    if (existing) {
      mergeDuplicateRecord(existing, item);
      // Register any newly discovered keys on the survivor
      const survivorScope =
        existing.type === "mubi" ? `${existing.category}::${existing.subCategory || ""}` : existing.category;
      const newTitleKey = normalizeTitleKey(survivorScope, existing.title);
      if (newTitleKey) byTitleKey.set(newTitleKey, existing);
      if (existing.originalTitle) {
        const newOrigKey = normalizeTitleKey(survivorScope, existing.originalTitle);
        if (newOrigKey) byOrigKey.set(newOrigKey, existing);
      }
      if (existing.type === "news" && urlKey) byUrl.set(urlKey, existing);
      continue;
    }

    result.push(item);
    if (item.id) byId.set(item.id, item);
    if (item.type === "news" && urlKey) byUrl.set(urlKey, item);
    if (titleKey) byTitleKey.set(titleKey, item);
    if (origKey) byOrigKey.set(origKey, item);
  }
  return result;
}

function normalizeDBShape(parsed) {
  const settings = Object.assign(
    {
      backendUrl: "/api/refresh",
      lastSyncAt: null,
      autoUpdateDisabled: true,
      emptyMubiCategories: [],
      deletedNoImageUrls: [],
      deletedUrls: []
    },
    parsed?.settings || {}
  );
  const sanitizeStringList = (arr, limit = 500) =>
    Array.from(
      new Set((Array.isArray(arr) ? arr : []).map(c => String(c || "").trim()).filter(Boolean))
    ).slice(-limit);
  settings.emptyMubiCategories = sanitizeStringList(settings.emptyMubiCategories, 100);
  settings.deletedNoImageUrls = sanitizeStringList(settings.deletedNoImageUrls, 500);
  settings.deletedUrls = sanitizeStringList(settings.deletedUrls, 500);
  return {
    articles: deduplicateArticles(Array.isArray(parsed?.articles) ? parsed.articles : []),
    archive_records: Array.isArray(parsed?.archive_records) ? parsed.archive_records : [],
    sync_logs: Array.isArray(parsed?.sync_logs) ? parsed.sync_logs : [],
    restore_logs: Array.isArray(parsed?.restore_logs) ? parsed.restore_logs : [],
    ig_drafts: Array.isArray(parsed?.ig_drafts) ? parsed.ig_drafts : [],
    settings
  };
}

export const CinemagDB = {
  data: null,
  canWrite: false,
  storageType: "local-cache",
  _saveInFlight: false,
  _saveQueued: false,

  /**
   * Instant local cache bootstrap (starts completely empty until user clicks Veriyi Yenile).
   */
  init() {
    try {
      // Remove legacy pre-seeded / previously fetched cache keys
      localStorage.removeItem("CINEMAG_NSQL_DB_V1");
      localStorage.removeItem("CINEMAG_DB_V2");
      const raw = localStorage.getItem(DB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.articles) && Array.isArray(parsed.archive_records)) {
          this.data = normalizeDBShape(parsed);
          return;
        }
      }
    } catch (err) {
      console.error("Yerel önbellek okuma hatası:", err);
    }

    this.data = buildEmptyDB();
    this.saveLocalCache();
  },

  /**
   * Synchronize with shared persistent server database (/api/db -> Netlify Blobs / local .data file).
   */
  async loadFromServer(canWrite = false) {
    this.canWrite = Boolean(canWrite);
    try {
      const res = await fetchSharedDB();
      if (res?.storage) {
        this.storageType = res.storage;
      }
      if (res?.exists && res.data && Array.isArray(res.data.articles)) {
        this.data = normalizeDBShape(res.data);
        this.saveLocalCache();
        return { synced: true, storage: res.storage };
      }

      // First-time server DB initialization by editor
      if (this.canWrite && this.data) {
        const saved = await saveSharedDB(this.data);
        if (saved?.storage) this.storageType = saved.storage;
      }
      return { synced: true, storage: res?.storage || "server" };
    } catch (err) {
      console.error("Kalıcı veri tabanı eşitleme hatası:", err);
      return { synced: false };
    }
  },

  saveLocalCache() {
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      try {
        // Fallback lightweight cache if full payload exceeds ~5MB localStorage quota
        const slim = {
          ...this.data,
          articles: (this.data.articles || []).map(a =>
            typeof a.content === "string" && a.content.length > 1200
              ? { ...a, content: a.content.slice(0, 1200) }
              : a
          ),
          archive_records: (this.data.archive_records || []).slice(0, 40)
        };
        localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(slim));
        return true;
      } catch {
        return false;
      }
    }
  },

  async _flushServerSave() {
    if (!this.canWrite || this._saveInFlight) return;
    this._saveInFlight = true;
    try {
      do {
        this._saveQueued = false;
        const res = await saveSharedDB(this.data);
        if (res?.storage) this.storageType = res.storage;
      } while (this._saveQueued);
    } catch (err) {
      console.error("Sunucu kayıt hatası:", err);
    } finally {
      this._saveInFlight = false;
    }
  },

  save() {
    this.saveLocalCache();
    if (this.canWrite) {
      this._saveQueued = true;
      void this._flushServerSave();
    }
    return true;
  },

  getNextVersion(originalId) {
    const existing = this.data.archive_records.filter(r => r.originalId === originalId);
    return existing.length + 1;
  },

  generateArchiveId(seqNum) {
    const now = new Date();
    const pad = n => String(n).padStart(2, "0");
    const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const timePart = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const seqPart = String(seqNum).padStart(3, "0");
    return `ARC-${datePart}-${timePart}-${seqPart}`;
  },

  getContentFingerprint(item) {
    return JSON.stringify({
      title: String(item?.title || "").trim(),
      summary: String(item?.summary || item?.synopsis || item?.purpose || "").trim(),
      content: String(item?.content || "").trim(),
      sourceUrl: String(item?.sourceUrl || "").trim().toLowerCase(),
      publishDate: String(item?.publishDate || "").trim(),
      category: String(item?.category || "").trim()
    });
  },

  snapshotAllActiveRecords() {
    const archivedAt = new Date().toISOString();
    let createdCount = 0;

    // Build latest fingerprint per originalId so identical unchanged records are never duplicated
    const latestFingerprintByOriginal = new Map();
    for (const rec of this.data.archive_records) {
      if (!latestFingerprintByOriginal.has(rec.originalId)) {
        latestFingerprintByOriginal.set(rec.originalId, this.getContentFingerprint(rec.payload));
      }
    }

    this.data.articles.forEach((item, index) => {
      const currentFp = this.getContentFingerprint(item);
      if (latestFingerprintByOriginal.get(item.id) === currentFp) {
        return; // Unchanged — skip duplicate archive record
      }

      const version = this.getNextVersion(item.id);
      const archiveRecord = {
        archiveId: this.generateArchiveId(index + 1),
        originalId: item.id,
        version: `v${version}`,
        title: item.title,
        category: item.category,
        subCategory: item.subCategory || "",
        source: item.source || "CINEMAG",
        sourceUrl: item.sourceUrl || "",
        publishDate: item.publishDate || "Belirtilmedi",
        archivedAt,
        restoredCount: 0,
        lastRestoredAt: null,
        payload: JSON.parse(JSON.stringify(item))
      };
      this.data.archive_records.unshift(archiveRecord);
      latestFingerprintByOriginal.set(item.id, currentFp);
      createdCount++;
    });

    if (createdCount > 0) this.save();
    return createdCount;
  },

  /**
   * Explicitly move an active record into Archive ("Arşive At").
   */
  archiveSingleRecord(articleId) {
    const idx = this.data.articles.findIndex(a => a.id === articleId);
    if (idx < 0) return null;
    const item = this.data.articles[idx];
    const version = this.getNextVersion(item.id);
    const rec = {
      archiveId: this.generateArchiveId(Math.floor(Math.random() * 900) + 100),
      originalId: item.id,
      version: `v${version}`,
      title: item.title,
      category: item.category,
      subCategory: item.subCategory || "",
      source: item.source || "CINEMAG",
      sourceUrl: item.sourceUrl || "",
      publishDate: item.publishDate || "Belirtilmedi",
      archivedAt: new Date().toISOString(),
      restoredCount: 0,
      lastRestoredAt: null,
      payload: JSON.parse(JSON.stringify(item))
    };
    this.data.archive_records.unshift(rec);
    this.data.articles.splice(idx, 1);
    this.save();
    return rec;
  },

  restoreArchiveRecord(archiveId) {
    const recIdx = this.data.archive_records.findIndex(r => r.archiveId === archiveId);
    if (recIdx < 0) return null;
    const rec = this.data.archive_records[recIdx];

    const restoredItem = JSON.parse(JSON.stringify(rec.payload));
    restoredItem.restoredFromArchiveId = rec.archiveId;
    restoredItem.restoredAt = new Date().toISOString();

    const existingIdx = this.data.articles.findIndex(a => a.id === restoredItem.id);
    if (existingIdx >= 0) {
      this.data.articles[existingIdx] = restoredItem;
    } else {
      this.data.articles.unshift(restoredItem);
    }

    const restoredAt = new Date().toISOString();
    const logEntry = {
      restoreId: `RST-${Date.now()}`,
      archiveId: rec.archiveId,
      originalId: rec.originalId,
      title: rec.title,
      category: rec.category,
      restoredAt
    };
    this.data.restore_logs.unshift(logEntry);
    this.data.archive_records.splice(recIdx, 1);
    this.save();
    return rec;
  },

  deleteArchiveRecord(archiveId) {
    const before = this.data.archive_records.length;
    this.data.archive_records = this.data.archive_records.filter(r => r.archiveId !== archiveId);
    this.save();
    return before !== this.data.archive_records.length;
  },

  getArticleById(articleId) {
    if (!articleId || !Array.isArray(this.data?.articles)) return null;
    return this.data.articles.find(a => a.id === articleId) || null;
  },

  getDeletedNoImageKeys() {
    const list = this.data?.settings?.deletedNoImageUrls;
    return Array.isArray(list) ? list : [];
  },

  getDeletedUrls() {
    const list = this.data?.settings?.deletedUrls;
    return Array.isArray(list) ? list : [];
  },

  deleteArticle(articleId) {
    const idx = this.data.articles.findIndex(a => a.id === articleId);
    if (idx < 0) return null;
    const [removed] = this.data.articles.splice(idx, 1);
    if (!this.data.settings) this.data.settings = {};

    const hasImg = hasValidImageUrl(removed);
    const canonUrl = removed.sourceUrl ? normalizeCanonicalUrl(removed.sourceUrl) : "";
    const titleScope =
      removed.type === "mubi" ? `${removed.category}::${removed.subCategory || ""}` : removed.category;
    const titleKey = normalizeTitleKey(titleScope, removed.title);

    if (!hasImg) {
      const next = new Set(this.getDeletedNoImageKeys());
      if (canonUrl) next.add(canonUrl);
      if (removed.id) next.add(removed.id);
      if (removed.type === "mubi" && titleKey) next.add(titleKey);
      this.data.settings.deletedNoImageUrls = Array.from(next).slice(-500);
    } else if (canonUrl) {
      const next = new Set(this.getDeletedUrls());
      next.add(canonUrl);
      this.data.settings.deletedUrls = Array.from(next).slice(-500);
    }

    this.save();
    return removed;
  },

  getEmptyMubiCategories() {
    const list = this.data?.settings?.emptyMubiCategories;
    return Array.isArray(list) ? list : [];
  },

  markMubiCategoryEmpty(category) {
    const clean = String(category || "").trim();
    if (!clean || !this.data) return false;
    if (!this.data.settings) this.data.settings = {};
    const current = this.getEmptyMubiCategories();
    if (current.includes(clean)) return false;
    this.data.settings.emptyMubiCategories = [...current, clean];
    this.save();
    return true;
  },

  unmarkMubiCategoryEmpty(category) {
    const clean = String(category || "").trim();
    if (!clean || !this.data?.settings?.emptyMubiCategories) return false;
    const current = this.getEmptyMubiCategories();
    if (!current.includes(clean)) return false;
    this.data.settings.emptyMubiCategories = current.filter(c => c !== clean);
    this.save();
    return true;
  },

  restoreEmptyMubiCategories() {
    if (!this.data?.settings) return 0;
    const count = this.getEmptyMubiCategories().length;
    if (count === 0) return 0;
    this.data.settings.emptyMubiCategories = [];
    this.save();
    return count;
  },

  mergeIncomingRecords(incomingItems, { persist = true } = {}) {
    if (!Array.isArray(incomingItems)) return 0;
    let added = 0;
    let updated = 0;
    let settingsChanged = false;

    const noImgSet = new Set(this.getDeletedNoImageKeys());
    const deletedSet = new Set(this.getDeletedUrls());

    const byId = new Map();
    const byUrl = new Map();
    const byTitleKey = new Map();
    const byOrigKey = new Map();

    this.data.articles.forEach(a => {
      if (a.id) byId.set(a.id, a);
      const urlKey = a.sourceUrl ? normalizeCanonicalUrl(a.sourceUrl) : "";
      if (a.type === "news" && urlKey) byUrl.set(urlKey, a);
      const titleScope = a.type === "mubi" ? `${a.category}::${a.subCategory || ""}` : a.category;
      const titleKey = normalizeTitleKey(titleScope, a.title);
      if (titleKey) byTitleKey.set(titleKey, a);
      if (a.originalTitle) {
        const origKey = normalizeTitleKey(titleScope, a.originalTitle);
        if (origKey) byOrigKey.set(origKey, a);
      }
    });

    incomingItems.forEach(item => {
      if (!item || !item.id || !item.title) return;
      const urlKey = item.sourceUrl ? normalizeCanonicalUrl(item.sourceUrl) : "";
      const hasImg = hasValidImageUrl(item);
      const titleScope = item.type === "mubi" ? `${item.category}::${item.subCategory || ""}` : item.category;
      const titleKey = normalizeTitleKey(titleScope, item.title);
      const origKey = item.originalTitle ? normalizeTitleKey(titleScope, item.originalTitle) : "";

      if ((urlKey && noImgSet.has(urlKey)) || noImgSet.has(item.id) || (titleKey && noImgSet.has(titleKey))) {
        if (!hasImg) return;
        if (urlKey) noImgSet.delete(urlKey);
        noImgSet.delete(item.id);
        if (titleKey) noImgSet.delete(titleKey);
        this.data.settings.deletedNoImageUrls = Array.from(noImgSet);
        settingsChanged = true;
      } else if (urlKey && deletedSet.has(urlKey)) {
        return;
      }
      const existing =
        byId.get(item.id) ||
        (item.type === "news" && urlKey ? byUrl.get(urlKey) : null) ||
        (titleKey ? byTitleKey.get(titleKey) : null) ||
        (origKey ? byOrigKey.get(origKey) : null);

      if (existing) {
        if (mergeDuplicateRecord(existing, item)) {
          const survivorScope =
            existing.type === "mubi" ? `${existing.category}::${existing.subCategory || ""}` : existing.category;
          const newTitleKey = normalizeTitleKey(survivorScope, existing.title);
          if (newTitleKey) byTitleKey.set(newTitleKey, existing);
          if (existing.originalTitle) {
            const newOrigKey = normalizeTitleKey(survivorScope, existing.originalTitle);
            if (newOrigKey) byOrigKey.set(newOrigKey, existing);
          }
          updated++;
        }
        return;
      }

      this.data.articles.unshift(item);
      byId.set(item.id, item);
      if (item.type === "news" && urlKey) byUrl.set(urlKey, item);
      if (titleKey) byTitleKey.set(titleKey, item);
      if (origKey) byOrigKey.set(origKey, item);
      added++;
    });

    if (added > 0 && this.data?.settings?.explicitlyReset) {
      delete this.data.settings.explicitlyReset;
    }
    if (persist && (added > 0 || updated > 0 || settingsChanged)) this.save();
    return added;
  },

  applyTranslations(translatedItems, { persist = true } = {}) {
    if (!Array.isArray(translatedItems) || translatedItems.length === 0) return 0;
    const byId = new Map();
    const byUrl = new Map();
    this.data.articles.forEach(a => {
      if (a.id) byId.set(a.id, a);
      const urlKey = a.sourceUrl ? normalizeCanonicalUrl(a.sourceUrl) : "";
      if (a.type === "news" && urlKey) byUrl.set(urlKey, a);
    });

    let updated = 0;
    translatedItems.forEach(tr => {
      if (!tr || !tr.translatedByGemini) return;
      const urlKey = tr.sourceUrl ? normalizeCanonicalUrl(tr.sourceUrl) : "";
      const target = (tr.id && byId.get(tr.id)) || (urlKey && byUrl.get(urlKey)) || null;
      if (!target) return;
      if (!target.originalTitle) target.originalTitle = target.title;
      target.title = tr.title || target.title;
      target.content = tr.content || target.content;
      target.summary = tr.summary || target.summary;
      if (target.type === "mubi" || target.type === "anime") {
        target.synopsis = tr.synopsis || tr.content || target.synopsis;
      }
      target.translatedByGemini = true;
      updated += 1;
    });

    if (persist && updated > 0) this.save();
    return updated;
  },

  getLatestInstagramDraftForItem(itemId) {
    if (!itemId || !Array.isArray(this.data.ig_drafts)) return null;
    return this.data.ig_drafts.find(d => d.sourceItem && d.sourceItem.id === itemId) || null;
  },

  saveInstagramDraft({ sourceItem, format, tone, model, instagram, selectedImage = "" }) {
    if (!Array.isArray(this.data.ig_drafts)) this.data.ig_drafts = [];
    const draft = {
      draftId: `IG-${Date.now()}`,
      createdAt: new Date().toISOString(),
      format,
      tone,
      model,
      selectedImage: selectedImage || sourceItem?.imageUrl || "",
      sourceItem: sourceItem ? JSON.parse(JSON.stringify(sourceItem)) : null,
      instagram: JSON.parse(JSON.stringify(instagram))
    };
    this.data.ig_drafts.unshift(draft);
    this.save();
    return draft;
  },

  deleteInstagramDraft(draftId) {
    if (!Array.isArray(this.data.ig_drafts)) return false;
    const before = this.data.ig_drafts.length;
    this.data.ig_drafts = this.data.ig_drafts.filter(d => d.draftId !== draftId);
    this.save();
    return before !== this.data.ig_drafts.length;
  },

  resetDatabase() {
    this.data = buildEmptyDB();
    this.data.settings.explicitlyReset = true;
    this.save();
  },

  buildExportPayload() {
    return {
      platform: "CINEMAG",
      exportedAt: new Date().toISOString(),
      schema: "NSQL-Relational-Snapshot-v1",
      data: this.data
    };
  }
};
