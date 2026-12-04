import fs from "node:fs";
import path from "node:path";

const PLACEHOLDERS = new Set(["", "your_gemini_api_key_here"]);

function readKeyFromFile(filename, key) {
  try {
    const abs = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(abs)) return "";
    const content = fs.readFileSync(abs, "utf8");
    const regex = new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*([^\\r\\n]*)`, "m");
    const match = content.match(regex);
    if (!match) return "";
    return match[1].trim().replace(/^["']|["']$/g, "").trim();
  } catch {
    return "";
  }
}

export function getEnvValue(key, fallback = "") {
  const fromProcess = String(process.env[key] || "").trim().replace(/^["']|["']$/g, "").trim();
  if (fromProcess && !PLACEHOLDERS.has(fromProcess)) {
    return fromProcess;
  }

  // Local development fallback: read strictly from .env (never from .env.example)
  const val = readKeyFromFile(".env", key);
  if (val && !PLACEHOLDERS.has(val)) {
    return val;
  }

  return fallback;
}
