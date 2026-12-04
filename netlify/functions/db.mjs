import fs from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { getAuthenticatedUser, jsonResponse } from "./_lib/session.mjs";
import { getEnvValue } from "./_lib/env.mjs";
import { readFirebaseDB, writeFirebaseDB } from "./_lib/firebase.mjs";
import { readLocalSqliteDB, writeLocalSqliteDB } from "./_lib/sqlite.mjs";
import { SEED_DB } from "./_data/seed-cinemag.mjs";

const STORE_NAME = "cinemag-db";
const BLOB_KEY = ".data/cinemag.json";
const LOCAL_DATA_DIR = path.resolve(process.cwd(), ".data");
const LOCAL_JSON_BACKUP = path.join(LOCAL_DATA_DIR, "cinemag.json");

function isNetlifyBlobsEnvironment() {
  return Boolean(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT || process.env.SITE_ID);
}

function getFirebaseConfig() {
  const databaseUrl = getEnvValue("FIREBASE_DATABASE_URL");
  if (!databaseUrl || !/^https:\/\//i.test(databaseUrl)) {
    return null;
  }
  return {
    databaseUrl,
    clientEmail: getEnvValue("FIREBASE_CLIENT_EMAIL"),
    privateKey: getEnvValue("FIREBASE_PRIVATE_KEY"),
    databaseSecret: getEnvValue("FIREBASE_DATABASE_SECRET")
  };
}

async function readNetlifyBlob() {
  const store = getStore(STORE_NAME);
  const data = await store.get(BLOB_KEY, { type: "json" });
  return data || null;
}

async function writeNetlifyBlob(payload, updatedAt, updatedBy) {
  const store = getStore(STORE_NAME);
  await store.setJSON(BLOB_KEY, {
    ...payload,
    updatedAt,
    updatedBy
  });
}

async function readLocalJsonBackup() {
  try {
    const raw = await fs.readFile(LOCAL_JSON_BACKUP, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && Array.isArray(parsed.articles) ? parsed : null;
  } catch (err) {
    if (err?.code === "ENOENT") return null;
    console.error("[db] Yerel JSON yedeği okuma hatası:", err);
    return null;
  }
}

async function writeLocalJsonBackup(payload, updatedAt, updatedBy) {
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  await fs.writeFile(
    LOCAL_JSON_BACKUP,
    JSON.stringify({ ...payload, updatedAt, updatedBy }, null, 2),
    "utf8"
  );
}

function hasArticles(record) {
  return Boolean(record && Array.isArray(record.articles) && record.articles.length > 0);
}

/**
 * Read priority:
 * - On Netlify: 1) Netlify Blobs (.data/cinemag.json), 2) Firebase RTDB backup (/data/cinemag.json), 3) Bundled 139-article seed
 * - Locally:    1) Local SQLite (.data/cinemag.db),    2) Local JSON backup (.data/cinemag.json), 3) Firebase RTDB, 4) Seed
 */
async function readPersistentDB() {
  const firebaseCfg = getFirebaseConfig();

  if (isNetlifyBlobsEnvironment()) {
    try {
      const blobData = await readNetlifyBlob();
      if (hasArticles(blobData) || blobData?.settings?.explicitlyReset) {
        return {
          data: blobData,
          storage: firebaseCfg ? "netlify-blobs+firebase" : "netlify-blobs"
        };
      }
    } catch (err) {
      console.error("[db] Netlify Blobs okuma hatası, Firebase yedeği deneniyor:", err);
    }

    if (firebaseCfg) {
      const fbData = await readFirebaseDB(firebaseCfg);
      if (hasArticles(fbData)) {
        // Re-hydrate Netlify Blobs in background if it was empty
        writeNetlifyBlob(fbData, fbData.updatedAt || new Date().toISOString(), fbData.updatedBy || "sync").catch(
          () => {}
        );
        return { data: fbData, storage: "firebase-rtdb" };
      }
    }

    if (hasArticles(SEED_DB)) {
      const updatedAt = new Date().toISOString();
      const updatedBy = "initial-seed";
      const hydrated = { ...SEED_DB, updatedAt, updatedBy };
      try {
        await writeNetlifyBlob(hydrated, updatedAt, updatedBy);
      } catch (err) {
        console.error("[db] Netlify Blobs ilk veri yazma hatası:", err);
      }
      if (firebaseCfg) {
        writeFirebaseDB(firebaseCfg, SEED_DB, updatedAt, updatedBy).catch(() => {});
      }
      return {
        data: hydrated,
        storage: firebaseCfg ? "netlify-blobs+firebase" : "netlify-blobs"
      };
    }

    return {
      data: null,
      storage: firebaseCfg ? "netlify-blobs+firebase" : "netlify-blobs"
    };
  }

  // Local environment
  try {
    const sqliteData = await readLocalSqliteDB();
    if (hasArticles(sqliteData) || sqliteData?.settings?.explicitlyReset) {
      return {
        data: sqliteData,
        storage: firebaseCfg ? "local-sqlite+firebase" : "local-sqlite"
      };
    }
  } catch (err) {
    console.error("[db] Yerel SQLite okuma hatası:", err);
  }

  const jsonBackup = await readLocalJsonBackup();
  if (hasArticles(jsonBackup)) {
    return { data: jsonBackup, storage: "local-json" };
  }

  if (firebaseCfg) {
    const fbData = await readFirebaseDB(firebaseCfg);
    if (hasArticles(fbData)) {
      return { data: fbData, storage: "firebase-rtdb" };
    }
  }

  if (hasArticles(SEED_DB)) {
    return {
      data: { ...SEED_DB, updatedAt: new Date().toISOString(), updatedBy: "initial-seed" },
      storage: "initial-seed"
    };
  }

  return {
    data: null,
    storage: firebaseCfg ? "local-sqlite+firebase" : "local-sqlite"
  };
}

/**
 * Dual-backup write:
 * - On Netlify: Primary = Netlify Blobs (.data/cinemag.json), Backup = Firebase RTDB (/data/cinemag.json)
 * - Locally:    Primary = Local SQLite (.data/cinemag.db),    Backup = .data/cinemag.json (+ Firebase if configured)
 */
async function writePersistentDB(payload, updatedAt, updatedBy) {
  const firebaseCfg = getFirebaseConfig();

  if (isNetlifyBlobsEnvironment()) {
    let primaryOk = false;
    let backupStatus = firebaseCfg ? "ok" : "disabled";

    try {
      await writeNetlifyBlob(payload, updatedAt, updatedBy);
      primaryOk = true;
    } catch (err) {
      console.error("[db] Netlify Blobs yazma hatası:", err);
    }

    if (firebaseCfg) {
      try {
        await writeFirebaseDB(firebaseCfg, payload, updatedAt, updatedBy);
      } catch (err) {
        console.error("[db] Firebase yedek yazma hatası:", err);
        backupStatus = "error";
        if (!primaryOk) throw err;
      }
    } else if (!primaryOk) {
      throw new Error("Netlify Blobs yazılamadı ve Firebase yedeği yapılandırılmamış.");
    }

    return {
      storage: primaryOk
        ? backupStatus === "ok"
          ? "netlify-blobs+firebase"
          : "netlify-blobs"
        : "firebase-rtdb",
      backup: backupStatus
    };
  }

  // Local environment: SQLite primary + .data/cinemag.json backup (+ optional Firebase mirror)
  await writeLocalSqliteDB(payload, updatedAt, updatedBy);
  let backupStatus = "local-json";

  try {
    await writeLocalJsonBackup(payload, updatedAt, updatedBy);
  } catch (err) {
    console.error("[db] .data/cinemag.json yedek yazma hatası:", err);
    backupStatus = "error";
  }

  if (firebaseCfg) {
    try {
      await writeFirebaseDB(firebaseCfg, payload, updatedAt, updatedBy);
      backupStatus = "local-json+firebase";
    } catch (err) {
      console.error("[db] Firebase yedek yazma hatası:", err);
    }
  }

  return {
    storage: firebaseCfg ? "local-sqlite+firebase" : "local-sqlite",
    backup: backupStatus
  };
}

export default async function handler(req) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return jsonResponse({ error: "Veri tabanına erişmek için oturum açmanız gerekir." }, 401);
  }

  if (req.method === "GET") {
    try {
      const { data, storage } = await readPersistentDB();
      return jsonResponse({
        exists: Boolean(data),
        storage,
        data
      });
    } catch (err) {
      console.error("[db] Okuma hatası:", err);
      return jsonResponse({ error: "Kalıcı veri tabanı okunamadı." }, 500);
    }
  }

  if (req.method === "PUT" || req.method === "POST") {
    if (user.role !== "editor") {
      return jsonResponse(
        { error: "Misafir oturumu yalnızca önizleme yetkisine sahiptir. Kayıt değişikliği yapılamaz." },
        403
      );
    }

    let body;
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: "Geçersiz JSON veri gövdesi." }, 400);
    }

    const dbPayload = body?.data;
    if (!dbPayload || !Array.isArray(dbPayload.articles) || !Array.isArray(dbPayload.archive_records)) {
      return jsonResponse({ error: "Geçersiz veri tabanı şeması." }, 400);
    }

    try {
      const updatedAt = new Date().toISOString();
      const { storage, backup } = await writePersistentDB(dbPayload, updatedAt, user.email);
      return jsonResponse({ saved: true, storage, backup, updatedAt });
    } catch (err) {
      console.error("[db] Yazma hatası:", err);
      return jsonResponse({ error: "Kalıcı veri tabanı kaydedilemedi." }, 500);
    }
  }

  return jsonResponse({ error: "Desteklenmeyen HTTP yöntemi." }, 405);
}
