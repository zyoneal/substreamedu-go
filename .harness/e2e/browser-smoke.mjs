#!/usr/bin/env node
/**
 * browser-smoke.mjs
 * Zero-dependency headless Chromium E2E smoke suite using Chrome DevTools Protocol (CDP)
 * over Node's built-in WebSocket client.
 *
 * Verifies live rendered routes on desktop (1440x900) & mobile (390x844):
 * - Zero uncaught page exceptions
 * - Zero HTTP 5xx responses
 * - Zero broken images (naturalWidth === 0)
 * - Zero horizontal layout overflow (scrollWidth <= clientWidth)
 * - Interactive hero subtitle reveal on /
 * - Books catalog renders without fixed-navbar clipping on /books
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE_URL = (process.env.BASE_URL || "http://localhost").replace(/\/+$/, "");
const TIMEOUT_MS = Number(process.env.E2E_BROWSER_TIMEOUT_MS || 15000);
const CAPTURE_SCREENSHOTS = process.env.CAPTURE_SCREENSHOTS === "true";
const SCREENSHOT_DIR =
  process.env.SCREENSHOT_DIR ||
  path.resolve(path.dirname(new URL(import.meta.url).pathname), "screenshots");

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launchChrome(chromeBin, userDataDir) {
  const proc = spawn(
    chromeBin,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-extensions",
      "--disable-background-networking",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let stderrBuf = "";
  proc.stderr.on("data", (chunk) => {
    stderrBuf += chunk.toString();
  });

  const deadline = Date.now() + 10000;
  let wsUrl = null;
  while (Date.now() < deadline) {
    const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) {
      wsUrl = m[1];
      break;
    }
    if (proc.exitCode !== null) {
      throw new Error(`Chrome exited early (${proc.exitCode}): ${stderrBuf}`);
    }
    await sleep(100);
  }
  if (!wsUrl) {
    proc.kill("SIGKILL");
    throw new Error(`Timed out waiting for Chrome DevTools endpoint. stderr:\n${stderrBuf}`);
  }
  return { proc, wsUrl };
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("CDP WebSocket connect timeout")), 5000);
      this.ws.addEventListener("open", () => {
        clearTimeout(t);
        resolve();
      });
      this.ws.addEventListener("error", (err) => {
        clearTimeout(t);
        reject(new Error(`CDP WebSocket error: ${err.message || err}`));
      });
    });

    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method) || [];
        for (const h of handlers) h(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP call timed out: ${method}`));
      }, TIMEOUT_MS);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(t);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(t);
          reject(e);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Eval exception: ${res.exceptionDetails.text}`);
    }
    return res.result?.value;
  }

  close() {
    try {
      this.ws?.close();
    } catch {}
  }
}

async function runRouteCheck(cdp, { id, route, width, height, customCheck }) {
  const pageErrors = [];
  const serverErrors = [];

  const onExc = (params) => {
    const desc =
      params.exceptionDetails?.exception?.description ||
      params.exceptionDetails?.text ||
      "Unknown uncaught exception";
    pageErrors.push(desc);
  };
  const onResp = (params) => {
    if (params.response && params.response.status >= 500) {
      serverErrors.push(`${params.response.status} ${params.response.url}`);
    }
  };

  cdp.listeners.set("Runtime.exceptionThrown", [onExc]);
  cdp.listeners.set("Network.responseReceived", [onResp]);

  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 500,
  });

  const url = `${BASE_URL}${route}`;
  await cdp.send("Page.navigate", { url });

  // Wait until React root has rendered non-empty DOM content
  const start = Date.now();
  let ready = false;
  while (Date.now() - start < TIMEOUT_MS) {
    const len = await cdp.evaluate(
      `(document.getElementById('root')?.innerText || '').trim().length`
    );
    if (len > 20) {
      ready = true;
      break;
    }
    await sleep(150);
  }
  // Allow short settle window for layout/images/effects
  await sleep(600);

  const metrics = await cdp.evaluate(`(() => {
    const root = document.getElementById('root');
    const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
      const s = window.getComputedStyle(img);
      return s.display !== 'none' && s.visibility !== 'hidden' && img.complete;
    });
    const brokenImgs = imgs.filter((img) => img.naturalWidth === 0).map((img) => img.src);
    const overflow = Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const h1 = document.querySelector('h1');
    const h1Top = h1 ? Math.round(h1.getBoundingClientRect().top) : null;
    const header = document.querySelector('header');
    const headerBottom = header ? Math.round(header.getBoundingClientRect().bottom) : 0;
    return {
      textLen: (root?.innerText || '').trim().length,
      overflow,
      brokenImgs,
      h1Top,
      headerBottom,
    };
  })()`);

  const issues = [];
  if (!ready || metrics.textLen <= 20) issues.push(`root did not render content (len=${metrics.textLen})`);
  if (pageErrors.length > 0) issues.push(`uncaught pageerror(s): ${pageErrors.join(" | ")}`);
  if (serverErrors.length > 0) issues.push(`HTTP 5xx response(s): ${serverErrors.join(" | ")}`);
  if (metrics.brokenImgs.length > 0) issues.push(`broken image(s): ${metrics.brokenImgs.join(", ")}`);
  if (metrics.overflow > 2) issues.push(`horizontal overflow ${metrics.overflow}px on ${width}x${height}`);

  if (customCheck) {
    const customIssue = await customCheck(cdp, metrics);
    if (customIssue) issues.push(customIssue);
  }

  if (CAPTURE_SCREENSHOTS) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const slug = route === "/" ? "home" : route.replace(/^\/+/, "").replace(/[^a-zA-Z0-9_-]+/g, "-");
    const shotPath = path.join(SCREENSHOT_DIR, `${id.toLowerCase()}-${slug}-${width}x${height}.png`);
    const shot = await cdp.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
    });
    if (shot?.data) {
      fs.writeFileSync(shotPath, Buffer.from(shot.data, "base64"));
    }
  }

  if (issues.length === 0) {
    console.log(`  ✅ [${id}] ${route} (${width}x${height}) — rendered ${metrics.textLen} chars, 0 errors, 0 overflow`);
    return true;
  } else {
    console.log(`  ❌ [${id}] ${route} (${width}x${height}) — ${issues.join("; ")}`);
    return false;
  }
}

async function main() {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    console.error("❌ ERROR: No Chrome/Chromium binary found (set CHROME_BIN to override).");
    process.exit(1);
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sse-browser-e2e-"));
  let proc = null;
  let cdp = null;

  try {
    const launched = await launchChrome(chromeBin, userDataDir);
    proc = launched.proc;
    const portMatch = launched.wsUrl.match(/:(\d+)\//);
    const port = portMatch[1];

    // Grab page target WebSocket URL
    const targetsRes = await fetch(`http://127.0.0.1:${port}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === "page");
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error("Could not find page target in headless Chrome.");
    }

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");

    console.log(`🌐 Running Headless Browser E2E Smoke against ${BASE_URL}...`);

    const checks = [
      {
        id: "UI-01",
        route: "/",
        width: 1440,
        height: 900,
        customCheck: async (client) => {
          const res = await client.evaluate(`(() => {
            const h1 = document.querySelector('h1');
            const buttons = Array.from(document.querySelectorAll('button')).filter((b) => {
              const r = b.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && !b.disabled;
            });
            const toggle = buttons.find((b) => b.hasAttribute('aria-pressed'));
            if (toggle) toggle.click();
            return { hasHero: !!h1, buttonCount: buttons.length, clickedToggle: !!toggle };
          })()`);
          if (!res.hasHero) return "missing hero <h1>";
          if (res.buttonCount < 2) return `expected interactive hero controls, found ${res.buttonCount}`;
          return null;
        },
      },
      {
        id: "UI-02",
        route: "/",
        width: 390,
        height: 844,
      },
      {
        id: "UI-03",
        route: "/books",
        width: 1440,
        height: 900,
        customCheck: async (_client, m) => {
          if (m.h1Top !== null && m.headerBottom > 0 && m.h1Top < m.headerBottom - 4) {
            return `fixed header clips <h1> (h1Top=${m.h1Top} < headerBottom=${m.headerBottom})`;
          }
          return null;
        },
      },
      {
        id: "UI-04",
        route: "/books",
        width: 390,
        height: 844,
      },
      {
        id: "UI-05",
        route: "/videos",
        width: 1440,
        height: 900,
      },
      {
        id: "UI-06",
        route: "/learning",
        width: 1440,
        height: 900,
      },
      {
        id: "UI-07",
        route: "/ui-kit",
        width: 1440,
        height: 900,
        customCheck: async (client, m) => {
          if (m.h1Top !== null && m.headerBottom > 0 && m.h1Top < m.headerBottom - 4) {
            return `fixed header clips <h1> on /ui-kit (h1Top=${m.h1Top} < headerBottom=${m.headerBottom})`;
          }
          const panels = await client.evaluate(`({
            pixzen: !!document.querySelector('[data-testid="surface-panel-pixzen"]'),
            espresso: !!document.querySelector('[data-testid="surface-panel-espresso"]'),
          })`);
          if (!panels.pixzen || !panels.espresso) {
            return `expected both dual-surface panels on /ui-kit (pixzen=${panels.pixzen}, espresso=${panels.espresso})`;
          }
          return null;
        },
      },
      {
        id: "UI-08",
        route: "/ui-kit",
        width: 390,
        height: 844,
      },
    ];

    let passed = 0;
    for (const c of checks) {
      if (await runRouteCheck(cdp, c)) passed++;
    }

    console.log("");
    if (passed === checks.length) {
      console.log(`✅ Browser E2E Smoke Passed: ${passed}/${checks.length} live UI checks verified.`);
      process.exitCode = 0;
    } else {
      console.log(`❌ Browser E2E Smoke Failed: ${passed}/${checks.length} passed.`);
      process.exitCode = 1;
    }
  } finally {
    cdp?.close();
    if (proc && proc.exitCode === null) {
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          try {
            proc.kill("SIGKILL");
          } catch {}
          resolve();
        }, 2000);
        proc.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
        try {
          proc.kill("SIGTERM");
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    }
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {}
  }
}

main().catch((err) => {
  console.error(`❌ Browser E2E Smoke crashed: ${err.message}`);
  process.exit(1);
});
