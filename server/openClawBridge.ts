export const OPENCLAW_ALLOWED_ACTION_TYPES = [
  "move",
  "click",
  "double_click",
  "right_click",
  "scroll",
  "type",
  "press",
  "hotkey",
  "wait",
  "screenshot"
] as const;

export type OpenClawActionType = (typeof OPENCLAW_ALLOWED_ACTION_TYPES)[number];

export type OpenClawAction = {
  type: OpenClawActionType;
  x?: number;
  y?: number;
  deltaY?: number;
  text?: string;
  key?: string;
  keys?: string[];
  ms?: number;
};

const ALLOWED_KEY_NAMES = new Set([
  "enter", "return", "tab", "escape", "esc", "backspace", "delete", "space",
  "up", "down", "left", "right", "home", "end", "pageup", "pagedown",
  "ctrl", "control", "alt", "shift", "win", "cmd", "meta",
  "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "f10", "f11", "f12"
]);

function isAllowedKey(raw: string): boolean {
  const k = raw.trim().toLowerCase();
  return ALLOWED_KEY_NAMES.has(k) || /^[a-z0-9]$/.test(k);
}

export function validateBridgeUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || "").trim().replace(/\/$/, "");
  if (!trimmed) return "";
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Invalid OpenClaw / Slingshot bridge URL.");
  }
  const host = parsed.hostname.toLowerCase();
  const isLocal = host === "localhost" || host === "127.0.0.1";
  if (parsed.protocol === "https:") return parsed.toString().replace(/\/$/, "");
  if (parsed.protocol === "http:" && isLocal) return parsed.toString().replace(/\/$/, "");
  throw new Error("Bridge URL must be https:// or http://localhost / http://127.0.0.1.");
}

export function validateDesktopActions(input: unknown): OpenClawAction[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new Error("Provide at least one desktop action.");
  }
  if (input.length > 10) {
    throw new Error("At most 10 desktop actions can run in a single batch.");
  }

  return input.map((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error(`Action #${index + 1} must be an object.`);
    }
    const item = raw as Record<string, unknown>;
    const type = String(item.type || "").trim().toLowerCase() as OpenClawActionType;
    if (!(OPENCLAW_ALLOWED_ACTION_TYPES as readonly string[]).includes(type)) {
      throw new Error(`Unsupported desktop action type "${type}" at #${index + 1}.`);
    }

    const clean: OpenClawAction = { type };

    if (type === "move" || type === "click" || type === "double_click" || type === "right_click") {
      const x = Number(item.x);
      const y = Number(item.y);
      if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 10000 || y < 0 || y > 10000) {
        throw new Error(`Action #${index + 1} (${type}) requires valid x, y screen coordinates (0-10000).`);
      }
      clean.x = Math.round(x);
      clean.y = Math.round(y);
    } else if (type === "scroll") {
      const deltaY = Number(item.deltaY ?? -300);
      if (!Number.isFinite(deltaY) || deltaY < -5000 || deltaY > 5000) {
        throw new Error(`Action #${index + 1} (scroll) requires deltaY between -5000 and 5000.`);
      }
      clean.deltaY = Math.round(deltaY);
      if (item.x !== undefined && item.y !== undefined) {
        const x = Number(item.x);
        const y = Number(item.y);
        if (Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 10000 && y >= 0 && y <= 10000) {
          clean.x = Math.round(x);
          clean.y = Math.round(y);
        }
      }
    } else if (type === "type") {
      if (typeof item.text !== "string" || item.text.length === 0 || item.text.length > 500 || item.text.includes("\u0000")) {
        throw new Error(`Action #${index + 1} (type) requires text between 1 and 500 characters.`);
      }
      clean.text = item.text;
    } else if (type === "press") {
      const key = String(item.key || "").trim().toLowerCase();
      if (!key || !isAllowedKey(key)) {
        throw new Error(`Action #${index + 1} (press) has unsupported key "${key}".`);
      }
      clean.key = key;
    } else if (type === "hotkey") {
      const keys = Array.isArray(item.keys)
        ? item.keys.map(k => String(k || "").trim().toLowerCase()).filter(Boolean)
        : String(item.key || "").split("+").map(k => k.trim().toLowerCase()).filter(Boolean);
      if (keys.length === 0 || keys.length > 4 || !keys.every(isAllowedKey)) {
        throw new Error(`Action #${index + 1} (hotkey) requires 1-4 valid keys.`);
      }
      clean.keys = keys;
    } else if (type === "wait") {
      const ms = Number(item.ms ?? 500);
      if (!Number.isFinite(ms) || ms < 50 || ms > 3000) {
        throw new Error(`Action #${index + 1} (wait) requires ms between 50 and 3000.`);
      }
      clean.ms = Math.round(ms);
    }

    return clean;
  });
}

type OpenClawRuntimeState = {
  bridgeUrl: string;
  bridgeToken: string;
  armed: boolean;
  lastEmergencyStopAt: string | null;
};

const state: OpenClawRuntimeState = {
  bridgeUrl: "",
  bridgeToken: "",
  armed: false,
  lastEmergencyStopAt: null
};

function readRuntimeEnv(name: string): string {
  const workerEnv = (globalThis as any).__workerEnv;
  if (workerEnv && typeof workerEnv === "object" && typeof workerEnv[name] === "string" && workerEnv[name].trim()) {
    return workerEnv[name].trim();
  }
  const procVal = process.env[name];
  return typeof procVal === "string" ? procVal.trim() : "";
}

function getEffectiveBridgeUrl(): string {
  return state.bridgeUrl
    || readRuntimeEnv("OPENCLAW_BRIDGE_URL")
    || readRuntimeEnv("G14_TUNNEL_URL")
    || "http://127.0.0.1:4000";
}

function getEffectiveBridgeToken(): string {
  return state.bridgeToken
    || readRuntimeEnv("OPENCLAW_BRIDGE_TOKEN")
    || readRuntimeEnv("SLINGSHOT_DESKTOP_TOKEN");
}

export function configureOpenClawBridge(input: {
  bridgeUrl?: string;
  bridgeToken?: string;
  armed?: boolean;
}) {
  if (input.bridgeUrl !== undefined) {
    state.bridgeUrl = validateBridgeUrl(input.bridgeUrl) || "http://127.0.0.1:4000";
  }
  if (typeof input.bridgeToken === "string" && input.bridgeToken.trim()) {
    state.bridgeToken = input.bridgeToken.trim().slice(0, 500);
  }
  if (typeof input.armed === "boolean") {
    state.armed = input.armed;
  }
  return getPublicOpenClawConfig();
}

export function emergencyStopOpenClaw() {
  state.armed = false;
  state.lastEmergencyStopAt = new Date().toISOString();
  return getPublicOpenClawConfig();
}

export function getPublicOpenClawConfig() {
  return {
    bridgeUrl: getEffectiveBridgeUrl(),
    hasToken: Boolean(getEffectiveBridgeToken()),
    armed: state.armed,
    lastEmergencyStopAt: state.lastEmergencyStopAt
  };
}

function isWorkerRuntime(): boolean {
  return typeof (globalThis as any).WebSocketPair !== "undefined";
}

function isLocalhostUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1";
  } catch {
    return false;
  }
}

export async function probeOpenClawBridge(): Promise<Record<string, any>> {
  const base = getPublicOpenClawConfig();
  const bridgeUrl = getEffectiveBridgeUrl();
  const bridgeToken = getEffectiveBridgeToken();
  if (!bridgeUrl) {
    return { ...base, connected: false, error: "Bridge URL is not configured." };
  }
  if (isWorkerRuntime() && isLocalhostUrl(bridgeUrl)) {
    return {
      ...base,
      connected: false,
      error: "Live site cannot reach 127.0.0.1/localhost. Run cloudflared tunnel --url http://localhost:4000 on your PC and enter the https://....trycloudflare.com URL."
    };
  }
  try {
    const headers: Record<string, string> = {
      "User-Agent": "LandFirstClient-OpenClaw/1.0",
      "ngrok-skip-browser-warning": "true"
    };
    if (bridgeToken) headers.Authorization = `Bearer ${bridgeToken}`;
    const res = await fetch(`${bridgeUrl}/openclaw/status`, {
      headers,
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) {
      return { ...base, connected: false, error: `Bridge returned HTTP ${res.status}` };
    }
    const data: any = await res.json();
    return {
      ...base,
      connected: true,
      bridgeDesktopEnabled: Boolean(data?.desktopEnabled),
      os: data?.os || "unknown",
      screen: data?.screen || null,
      openclawGateway: Boolean(data?.openclawGateway)
    };
  } catch (error: any) {
    return { ...base, connected: false, error: error?.message || "Bridge unreachable" };
  }
}

export async function captureOpenClawScreenshot(): Promise<{ imageDataUrl: string; width?: number; height?: number }> {
  if (!state.armed) {
    throw new Error("OpenClaw desktop control is disarmed. Arm it in P.A.C. Computer tab first.");
  }
  const bridgeUrl = getEffectiveBridgeUrl();
  if (isWorkerRuntime() && isLocalhostUrl(bridgeUrl)) {
    throw new Error("Your live Cloudflare site cannot reach http://127.0.0.1:4000 on your PC. Start g14-slingshot.cjs + `cloudflared tunnel --url http://localhost:4000` on your PC and paste the https://....trycloudflare.com URL.");
  }
  const bridgeToken = getEffectiveBridgeToken();
  if (!bridgeToken) {
    throw new Error("Set the OpenClaw / Slingshot desktop token before requesting a screenshot.");
  }
  const res = await fetch(`${bridgeUrl}/openclaw/screenshot`, {
    headers: {
      Authorization: `Bearer ${bridgeToken}`,
      "User-Agent": "LandFirstClient-OpenClaw/1.0",
      "ngrok-skip-browser-warning": "true"
    },
    signal: AbortSignal.timeout(10000)
  });
  const rawText = await res.text().catch(() => "");
  let data: any = {};
  try { data = rawText ? JSON.parse(rawText) : {}; } catch { }
  if (!res.ok || !data?.imageDataUrl) {
    const snippet = !data?.error && rawText ? `: ${rawText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 140)}` : "";
    throw new Error(data?.error || `Screenshot failed (HTTP ${res.status})${snippet}`);
  }
  return {
    imageDataUrl: String(data.imageDataUrl),
    width: typeof data.width === "number" ? data.width : undefined,
    height: typeof data.height === "number" ? data.height : undefined
  };
}

export async function executeOpenClawActions(rawActions: unknown): Promise<{
  success: boolean;
  executedCount: number;
  results: Array<{ step: number; type: string; ok: boolean; detail?: string }>;
}> {
  if (!state.armed) {
    throw new Error("OpenClaw desktop control is disarmed. Arm it in P.A.C. Computer tab before running mouse/keyboard actions.");
  }
  const bridgeUrl = getEffectiveBridgeUrl();
  if (isWorkerRuntime() && isLocalhostUrl(bridgeUrl)) {
    throw new Error("Your live Cloudflare site cannot reach http://127.0.0.1:4000 on your PC. Paste your https://....trycloudflare.com tunnel URL first.");
  }
  const bridgeToken = getEffectiveBridgeToken();
  if (!bridgeToken) {
    throw new Error("OpenClaw / Slingshot desktop token is missing.");
  }
  const actions = validateDesktopActions(rawActions);
  const res = await fetch(`${bridgeUrl}/openclaw/action`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${bridgeToken}`,
      "User-Agent": "LandFirstClient-OpenClaw/1.0",
      "ngrok-skip-browser-warning": "true"
    },
    body: JSON.stringify({ actions }),
    signal: AbortSignal.timeout(20000)
  });
  const rawText = await res.text().catch(() => "");
  let data: any = {};
  try { data = rawText ? JSON.parse(rawText) : {}; } catch { }
  if (!res.ok) {
    const snippet = !data?.error && rawText ? `: ${rawText.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 140)}` : "";
    throw new Error(data?.error || `Desktop action bridge returned HTTP ${res.status}${snippet}`);
  }
  return {
    success: Boolean(data?.success ?? true),
    executedCount: Number(data?.executedCount ?? actions.length),
    results: Array.isArray(data?.results) ? data.results : []
  };
}
