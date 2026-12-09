import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import os from "os";
import { fileURLToPath } from "url";
import { createAuthApi, getExternalVaultDir, getStoreDir, initializeAuthPersistence } from "./server/authApi.js";
import { createWorkspaceApi, initializeWorkspaceProtection } from "./server/workspaceApi.js";
import { createAiExcelImportApi } from "./server/aiExcelImportApi.js";
import { createMutationGate } from "./server/mutationGate.js";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getCliArg(flagName: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith(`${flagName}=`)) {
      return arg.slice(flagName.length + 1).trim();
    }
    if (arg === flagName && args[i + 1] && !args[i + 1].startsWith("--")) {
      return args[i + 1].trim();
    }
  }
  return undefined;
}

function getLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const addresses: string[] = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      const isIPv4 = net.family === "IPv4" || (net as any).family === 4;
      if (isIPv4 && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return Array.from(new Set(addresses));
}

async function startServer() {
  const app = express();

  // Security response headers (iframe and HTTP-LAN compatible)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });

  app.use(createMutationGate());

  // Verify & hydrate persistent Library vault + standby backup + external mirror at boot
  await initializeAuthPersistence();
  await initializeWorkspaceProtection();

  // Mount Auth, Centralized Workspace DB, and AI Excel Import API endpoints
  app.use(createAuthApi());
  app.use(createWorkspaceApi());
  app.use(createAiExcelImportApi());

  // Health check endpoints for LAN monitoring, Cloud Run, and load balancers
  const healthEndpoints = ["/health", "/healthz", "/api/health", "/_health", "/_ah/health"];
  app.get(healthEndpoints, (_req, res) => {
    res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
  });

  const isProduction = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (isProduction || (fs.existsSync(distDir) && fs.existsSync(path.join(distDir, "index.html")))) {
    // Production / built static mode
    app.use(express.static(distDir, {
      maxAge: "1h",
      etag: true,
      setHeaders: (res, filePath) => {
        if (path.basename(filePath) === "index.html") {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        }
      },
    }));
    app.get("*", (_req, res) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        return res.sendFile(indexPath);
      }
      res.status(404).send("Not found");
    });
  } else {
    // Development mode with Vite dev server middleware
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const host = getCliArg("--host") || process.env.HOST || "0.0.0.0";
  const cliPort = getCliArg("--port");
  const primaryPort = cliPort ? parseInt(cliPort, 10) : (process.env.PORT ? parseInt(process.env.PORT, 10) : 3000);
  const secondaryPort = !cliPort && primaryPort === 3000 ? 8080 : (primaryPort === 8080 ? 3000 : null);

  function startListener(port: number, label: string, logAccessUrls = false) {
    try {
      const server = app.listen(port, host, () => {
        console.log(`[AutoTDS Server] ${label} listening on http://${host}:${port}`);
        if (logAccessUrls) {
          const lanIps = getLanIpv4Addresses();
          console.log(`[AutoTDS] Local URL:   http://localhost:${port}`);
          if (lanIps.length > 0) {
            lanIps.forEach((ip) => {
              console.log(`[AutoTDS] LAN URL:     http://${ip}:${port}`);
            });
          } else {
            console.log(`[AutoTDS] LAN URL:     http://<YOUR-LAN-IP>:${port}`);
          }
          console.log(`[AutoTDS] Central DB:  ${getStoreDir()}`);
          console.log(`[AutoTDS] Vault Copy:  ${getExternalVaultDir()}`);
        }
      });

      server.on("error", (err: any) => {
        if (err.code === "EADDRINUSE") {
          console.log(`[AutoTDS Server] Port ${port} is already in use (${label}).`);
        } else {
          console.error(`[AutoTDS Server] Error on port ${port}:`, err.message);
        }
      });

      return server;
    } catch (err: any) {
      console.log(`[AutoTDS Server] Could not bind to port ${port}:`, err.message);
    }
  }

  startListener(primaryPort, "Primary listener", true);

  if (secondaryPort) {
    startListener(secondaryPort, "Secondary listener", false);
  }
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
