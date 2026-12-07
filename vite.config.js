import { defineConfig, loadEnv } from "vite";
import path from "node:path";
import { pathToFileURL } from "node:url";

const API_ROUTE_MAP = {
  "/api/auth/login": "netlify/functions/auth-login.mjs",
  "/api/auth/me": "netlify/functions/auth-me.mjs",
  "/api/auth/logout": "netlify/functions/auth-logout.mjs",
  "/api/ai/assist": "netlify/functions/ai-assist.mjs",
  "/api/refresh": "netlify/functions/refresh.mjs",
  "/api/db": "netlify/functions/db.mjs",
  "/api/image-proxy": "netlify/functions/image-proxy.mjs"
};

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", chunk => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function localNetlifyFunctionsPlugin(initialEnv) {
  return {
    name: "local-netlify-functions",
    configureServer(server) {
      const syncEnv = envObj => {
        Object.entries(envObj).forEach(([k, v]) => {
          if (v !== undefined && v !== "") {
            process.env[k] = v;
          }
        });
      };

      syncEnv(initialEnv);

      server.middlewares.use(async (req, res, next) => {
        const cleanUrl = (req.url || "").split("?")[0];
        const targetFile = API_ROUTE_MAP[cleanUrl];
        if (!targetFile) return next();

        // Reload .env dynamically on every local API request so edits take effect without restart
        syncEnv(loadEnv("development", process.cwd(), ""));

        try {
          const absPath = path.resolve(process.cwd(), targetFile);
          const modUrl = `${pathToFileURL(absPath).href}?t=${Date.now()}`;
          const mod = await import(modUrl);
          const handler = mod.default || mod.handler;
          if (typeof handler !== "function") {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: "Fonksiyon işleyicisi bulunamadı." }));
            return;
          }

          const body = ["POST", "PUT", "PATCH"].includes(req.method || "")
            ? await readRawBody(req)
            : undefined;

          const headers = new Headers();
          Object.entries(req.headers).forEach(([k, v]) => {
            if (Array.isArray(v)) headers.set(k, v.join(", "));
            else if (typeof v === "string") headers.set(k, v);
          });

          const fullUrl = `http://${req.headers.host || "localhost:5173"}${req.url}`;
          const webReq = new Request(fullUrl, {
            method: req.method,
            headers,
            body
          });

          const webRes = await handler(webReq, {});
          res.statusCode = webRes.status;

          if (typeof webRes.headers.getSetCookie === "function") {
            const cookies = webRes.headers.getSetCookie();
            if (cookies.length > 0) {
              res.setHeader("Set-Cookie", cookies);
            }
          }
          webRes.headers.forEach((value, key) => {
            if (key.toLowerCase() !== "set-cookie") {
              res.setHeader(key, value);
            }
          });

          const respBuf = Buffer.from(await webRes.arrayBuffer());
          res.end(respBuf);
        } catch (err) {
          console.error("[local-netlify-functions]", err);
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ error: "Yerel API yürütme hatası." }));
        }
      });
    }
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [localNetlifyFunctionsPlugin(env)],
    esbuild: {
      drop: mode === "production" ? ["debugger"] : []
    },
    build: {
      outDir: "dist",
      target: "es2022",
      cssMinify: true,
      minify: "esbuild",
      sourcemap: false
    }
  };
});
