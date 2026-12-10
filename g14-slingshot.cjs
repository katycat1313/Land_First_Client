/**
 * Opportunity Radar - G14 Slingshot Crawler & Proxy Bridge
 * 
 * Run this on your ASUS G14 laptop or local machine to forward scraping requests
 * through your residential IP, completely bypassing datacenter IP bans (Reddit, Quora, etc.)
 * 
 * Usage:
 *   node g14-slingshot.js
 *   
 * To expose via Cloudflare Tunnel:
 *   cloudflared tunnel --url http://localhost:4000
 * 
 * To expose via Pinggy:
 *   ssh -p 443 -R0:localhost:4000 a.pinggy.io
 * 
 * To expose via ngrok:
 *   ngrok http 4000
 */

const http = require("http");
const https = require("https");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { URL } = require("url");

// Load .env and .env.local if present so local token settings work seamlessly
for (const envFile of [".env", ".env.local"]) {
  try {
    const fullPath = path.join(__dirname, envFile);
    if (fs.existsSync(fullPath)) {
      const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
        if (match && !process.env[match[1]]) {
          process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
        }
      }
    }
  } catch { }
}

const PORT = process.env.SLINGSHOT_PORT || 4000;
const cliEnableDesktop = process.argv.includes("--desktop");
const DESKTOP_TOKEN = (process.env.SLINGSHOT_DESKTOP_TOKEN || process.env.OPENCLAW_BRIDGE_TOKEN || "").trim();
const DESKTOP_CONTROL_ENABLED = (process.env.ENABLE_DESKTOP_CONTROL === "true" || cliEnableDesktop) && DESKTOP_TOKEN.length >= 8;
const OPENCLAW_GATEWAY_URL = (process.env.OPENCLAW_GATEWAY_URL || "").trim().replace(/\/$/, "");
const OPENCLAW_GATEWAY_TOKEN = (process.env.OPENCLAW_GATEWAY_TOKEN || "").trim();

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

function isAuthorizedDesktopRequest(req) {
  if (!DESKTOP_TOKEN) return false;
  const auth = String(req.headers.authorization || "");
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  const provided = Buffer.from(match[1].trim());
  const expected = Buffer.from(DESKTOP_TOKEN);
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

function readJsonBody(req, limitBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let body = "";
    let size = 0;
    req.on("data", chunk => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error("Request body too large."));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(new Error("Invalid JSON body."));
      }
    });
    req.on("error", reject);
  });
}

const WIN_SCREENSHOT_PS = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bitmap = New-Object System.Drawing.Bitmap($bounds.Width, $bounds.Height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
$ms = New-Object System.IO.MemoryStream
$encoder = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
$ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, 70L)
$bitmap.Save($ms, $encoder, $ep)
$b64 = [Convert]::ToBase64String($ms.ToArray())
$graphics.Dispose()
$bitmap.Dispose()
$ms.Dispose()
@{ width = $bounds.Width; height = $bounds.Height; imageDataUrl = "data:image/jpeg;base64,$b64" } | ConvertTo-Json -Compress
`;

const WIN_ACTIONS_PS = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class WinInput {
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, UIntPtr dwExtraInfo);
}
"@
function Escape-SendKeys([string]$s) {
  $sb = New-Object System.Text.StringBuilder
  foreach ($ch in $s.ToCharArray()) {
    switch ($ch) {
      '+' { [void]$sb.Append('{+}') }
      '^' { [void]$sb.Append('{^}') }
      '%' { [void]$sb.Append('{%}') }
      '~' { [void]$sb.Append('{~}') }
      '(' { [void]$sb.Append('{(}') }
      ')' { [void]$sb.Append('{)}') }
      '{' { [void]$sb.Append('{{}') }
      '}' { [void]$sb.Append('{}}') }
      '[' { [void]$sb.Append('{[}') }
      ']' { [void]$sb.Append('{]}') }
      default { [void]$sb.Append($ch) }
    }
  }
  return $sb.ToString()
}
function Map-Key([string]$k) {
  switch ($k.ToLower()) {
    'enter' { return '{ENTER}' }
    'return' { return '{ENTER}' }
    'tab' { return '{TAB}' }
    'escape' { return '{ESC}' }
    'esc' { return '{ESC}' }
    'backspace' { return '{BACKSPACE}' }
    'delete' { return '{DELETE}' }
    'space' { return ' ' }
    'up' { return '{UP}' }
    'down' { return '{DOWN}' }
    'left' { return '{LEFT}' }
    'right' { return '{RIGHT}' }
    'home' { return '{HOME}' }
    'end' { return '{END}' }
    'pageup' { return '{PGUP}' }
    'pagedown' { return '{PGDN}' }
    default {
      if ($k -match '^f([1-9]|1[0-2])$') { return '{' + $k.ToUpper() + '}' }
      return $k.ToLower()
    }
  }
}
$actions = $env:OPENCLAW_ACTIONS_JSON | ConvertFrom-Json
$results = @()
$step = 0
foreach ($a in $actions) {
  $step++
  $t = [string]$a.type
  if ($t -eq 'move') {
    [WinInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
  } elseif ($t -eq 'click') {
    [WinInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
    Start-Sleep -Milliseconds 35
    [WinInput]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
    [WinInput]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  } elseif ($t -eq 'double_click') {
    [WinInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
    Start-Sleep -Milliseconds 35
    [WinInput]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
    [WinInput]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 50
    [WinInput]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
    [WinInput]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  } elseif ($t -eq 'right_click') {
    [WinInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
    Start-Sleep -Milliseconds 35
    [WinInput]::mouse_event(0x0008, 0, 0, 0, [UIntPtr]::Zero)
    [WinInput]::mouse_event(0x0010, 0, 0, 0, [UIntPtr]::Zero)
  } elseif ($t -eq 'scroll') {
    if ($null -ne $a.x -and $null -ne $a.y) {
      [WinInput]::SetCursorPos([int]$a.x, [int]$a.y) | Out-Null
    }
    [WinInput]::mouse_event(0x0800, 0, 0, [int]$a.deltaY, [UIntPtr]::Zero)
  } elseif ($t -eq 'type') {
    $escaped = Escape-SendKeys([string]$a.text)
    [System.Windows.Forms.SendKeys]::SendWait($escaped)
  } elseif ($t -eq 'press') {
    $mapped = Map-Key([string]$a.key)
    [System.Windows.Forms.SendKeys]::SendWait($mapped)
  } elseif ($t -eq 'hotkey') {
    $mods = ''
    $mainKey = ''
    foreach ($k in $a.keys) {
      $kl = [string]$k
      if ($kl -eq 'ctrl' -or $kl -eq 'control') { $mods += '^' }
      elseif ($kl -eq 'alt') { $mods += '%' }
      elseif ($kl -eq 'shift') { $mods += '+' }
      else { $mainKey = Map-Key($kl) }
    }
    if ($mainKey) { [System.Windows.Forms.SendKeys]::SendWait($mods + $mainKey) }
  } elseif ($t -eq 'wait') {
    Start-Sleep -Milliseconds ([int]$a.ms)
  }
  $results += @{ step = $step; type = $t; ok = $true }
}
@{ success = $true; executedCount = $step; results = $results } | ConvertTo-Json -Compress
`;

function captureScreenLocal() {
  if (process.platform === "win32") {
    const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-Command", WIN_SCREENSHOT_PS], {
      encoding: "utf8",
      timeout: 9000,
      maxBuffer: 12 * 1024 * 1024
    });
    return JSON.parse(out.trim());
  }
  if (process.platform === "linux") {
    const tmp = require("path").join(require("os").tmpdir(), `openclaw-shot-${Date.now()}.png`);
    execFileSync("scrot", [tmp], { timeout: 6000 });
    const b64 = require("fs").readFileSync(tmp).toString("base64");
    require("fs").unlinkSync(tmp);
    return { imageDataUrl: `data:image/png;base64,${b64}` };
  }
  if (process.platform === "darwin") {
    const tmp = require("path").join(require("os").tmpdir(), `openclaw-shot-${Date.now()}.jpg`);
    execFileSync("screencapture", ["-x", "-t", "jpg", tmp], { timeout: 6000 });
    const b64 = require("fs").readFileSync(tmp).toString("base64");
    require("fs").unlinkSync(tmp);
    return { imageDataUrl: `data:image/jpeg;base64,${b64}` };
  }
  throw new Error(`Screenshot not supported on platform: ${process.platform}`);
}

function executeDesktopActionsLocal(actions) {
  if (process.platform === "win32") {
    const out = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-Command", WIN_ACTIONS_PS], {
      encoding: "utf8",
      timeout: 18000,
      env: { ...process.env, OPENCLAW_ACTIONS_JSON: JSON.stringify(actions) }
    });
    return JSON.parse(out.trim());
  }
  if (process.platform === "linux") {
    const results = [];
    for (let i = 0; i < actions.length; i++) {
      const a = actions[i];
      if (a.type === "move") execFileSync("xdotool", ["mousemove", String(a.x), String(a.y)]);
      else if (a.type === "click") execFileSync("xdotool", ["mousemove", String(a.x), String(a.y), "click", "1"]);
      else if (a.type === "double_click") execFileSync("xdotool", ["mousemove", String(a.x), String(a.y), "click", "--repeat", "2", "1"]);
      else if (a.type === "right_click") execFileSync("xdotool", ["mousemove", String(a.x), String(a.y), "click", "3"]);
      else if (a.type === "scroll") execFileSync("xdotool", ["click", a.deltaY < 0 ? "5" : "4"]);
      else if (a.type === "type") execFileSync("xdotool", ["type", "--clearmodifiers", String(a.text)]);
      else if (a.type === "press") execFileSync("xdotool", ["key", String(a.key)]);
      else if (a.type === "hotkey") execFileSync("xdotool", ["key", (a.keys || []).join("+")]);
      else if (a.type === "wait") execFileSync("sleep", [String((Number(a.ms) || 500) / 1000)]);
      results.push({ step: i + 1, type: a.type, ok: true });
    }
    return { success: true, executedCount: results.length, results };
  }
  throw new Error(`Desktop mouse/keyboard control is currently built for Windows and Linux xdotool (detected ${process.platform}).`);
}

const server = http.createServer(async (req, res) => {
  // Enable CORS for your published app
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");

  if (req.method === "OPTIONS") {
    res.writeHead(200);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);

  // Health check endpoint
  if (parsedUrl.pathname === "/" || parsedUrl.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: "online",
      service: "G14 Slingshot Crawler Bridge",
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    }));
    return;
  }

  // Proxy / Scraping Relay endpoint: /proxy?url=https://... or POST /proxy
  if (parsedUrl.pathname === "/proxy" || parsedUrl.pathname === "/crawl") {
    let targetUrl = parsedUrl.searchParams.get("url");

    if (req.method === "POST") {
      let body = "";
      req.on("data", chunk => { body += chunk; });
      req.on("end", async () => {
        try {
          if (body) {
            const parsedBody = JSON.parse(body);
            if (parsedBody.url) targetUrl = parsedBody.url;
          }
          await executeFetch(targetUrl, req, res);
        } catch (e) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Invalid JSON body", details: e.message }));
        }
      });
      return;
    }

    await executeFetch(targetUrl, req, res);
    return;
  }

  // Local LLM Relay / Proxy endpoint: POST /ollama
  if (parsedUrl.pathname === "/ollama" || parsedUrl.pathname.startsWith("/ollama/")) {
    const targetPath = parsedUrl.pathname.replace(/^\/ollama/, "") || "/api/chat";
    const localOllamaUrl = `http://localhost:11434${targetPath}`;
    console.log(`[G14 Slingshot] 🤖 Relaying LLM request (${req.method}) to local Ollama: ${localOllamaUrl}`);

    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", async () => {
      try {
        const response = await fetch(localOllamaUrl, {
          method: req.method,
          headers: { "Content-Type": "application/json" },
          body: req.method !== "GET" && req.method !== "HEAD" ? body : undefined
        });

        const responseText = await response.text();
        res.writeHead(response.status, { "Content-Type": "application/json" });
        res.end(responseText);
        console.log(`[G14 Slingshot] 🤖 Relayed response from local Ollama (Status: ${response.status})`);
      } catch (err) {
        console.error(`[G14 Slingshot] ❌ Local Ollama relay error:`, err.message);
        res.writeHead(502, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Local Ollama is offline or unreachable.", details: err.message }));
      }
    });
    return;
  }

  // OpenClaw Desktop Control & Screen Observation endpoints (opt-in + Bearer token required)
  if (parsedUrl.pathname === "/openclaw/status") {
    return sendJson(res, 200, {
      status: "online",
      desktopEnabled: DESKTOP_CONTROL_ENABLED,
      requiresToken: true,
      os: process.platform,
      openclawGateway: Boolean(OPENCLAW_GATEWAY_URL)
    });
  }

  if (parsedUrl.pathname === "/openclaw/screenshot") {
    if (!DESKTOP_CONTROL_ENABLED) {
      return sendJson(res, 403, { error: "Desktop control is disabled. Start g14-slingshot.cjs with ENABLE_DESKTOP_CONTROL=true and SLINGSHOT_DESKTOP_TOKEN." });
    }
    if (!isAuthorizedDesktopRequest(req)) {
      return sendJson(res, 401, { error: "Unauthorized desktop bridge token." });
    }
    try {
      const shot = captureScreenLocal();
      return sendJson(res, 200, { success: true, ...shot });
    } catch (err) {
      return sendJson(res, 500, { error: err.message || "Screenshot failed." });
    }
  }

  if (parsedUrl.pathname === "/openclaw/action" && req.method === "POST") {
    if (!DESKTOP_CONTROL_ENABLED) {
      return sendJson(res, 403, { error: "Desktop control is disabled. Start g14-slingshot.cjs with ENABLE_DESKTOP_CONTROL=true and SLINGSHOT_DESKTOP_TOKEN." });
    }
    if (!isAuthorizedDesktopRequest(req)) {
      return sendJson(res, 401, { error: "Unauthorized desktop bridge token." });
    }
    try {
      const body = await readJsonBody(req);
      if (OPENCLAW_GATEWAY_URL) {
        const gwRes = await fetch(`${OPENCLAW_GATEWAY_URL}/tools/invoke`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(OPENCLAW_GATEWAY_TOKEN ? { Authorization: `Bearer ${OPENCLAW_GATEWAY_TOKEN}` } : {})
          },
          body: JSON.stringify({ tool: "computer", args: { actions: body.actions || [] } })
        });
        if (gwRes.ok) {
          const gwData = await gwRes.json();
          return sendJson(res, 200, { success: true, gateway: true, ...gwData });
        }
      }
      const actions = Array.isArray(body.actions) ? body.actions : [];
      if (actions.length === 0 || actions.length > 10) {
        return sendJson(res, 400, { error: "Provide 1-10 valid desktop actions." });
      }
      const result = executeDesktopActionsLocal(actions);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 500, { error: err.message || "Desktop action failed." });
    }
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Endpoint not found. Use /health, /proxy?url=<TARGET_URL>, or /openclaw/status" }));
});

async function executeFetch(targetUrl, clientReq, clientRes) {
  if (!targetUrl) {
    clientRes.writeHead(400, { "Content-Type": "application/json" });
    clientRes.end(JSON.stringify({ error: "Missing 'url' query parameter or JSON body." }));
    return;
  }

  console.log(`[G14 Slingshot] 🚀 Relaying residential request to: ${targetUrl}`);

  try {
    const fetchHeaders = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
      "Accept": "application/json, text/xml, application/xml, text/html, */*",
      "Accept-Language": "en-US,en;q=0.9",
      "Cache-Control": "no-cache"
    };

    const response = await fetch(targetUrl, {
      headers: fetchHeaders,
      redirect: "follow"
    });

    const contentType = response.headers.get("content-type") || "text/plain";
    const responseText = await response.text();

    console.log(`[G14 Slingshot] ✅ Fetched ${targetUrl} (Status: ${response.status}, Size: ${responseText.length} bytes)`);

    clientRes.writeHead(response.status, {
      "Content-Type": contentType,
      "X-Slingshot-Status": "relayed",
      "X-Target-Status": String(response.status)
    });
    clientRes.end(responseText);
  } catch (err) {
    console.error(`[G14 Slingshot] ❌ Fetch error for ${targetUrl}:`, err.message);
    clientRes.writeHead(502, { "Content-Type": "application/json" });
    clientRes.end(JSON.stringify({
      error: "G14 Slingshot fetch failed",
      targetUrl,
      details: err.message
    }));
  }
}

server.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`⚡ G14 Slingshot Crawler Bridge is RUNNING on port ${PORT}`);
  console.log(`🚀 Ready to relay live requests!`);
  console.log(`🔗 Local Health Check: http://localhost:${PORT}/health`);
  console.log(`🖱️ OpenClaw Desktop Control: ${DESKTOP_CONTROL_ENABLED ? "ENABLED (token required)" : `DISABLED (${DESKTOP_TOKEN.length < 8 ? "set SLINGSHOT_DESKTOP_TOKEN >= 8 chars" : "set ENABLE_DESKTOP_CONTROL=true or pass --desktop"})`}`);
  console.log(`====================================================`);
});
