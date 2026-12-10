export const PAC_ALLOWED_PLATFORMS = [
  "hn",
  "stackexchange",
  "mastodon",
  "discourse",
  "rss",
  "quora",
  "github"
] as const;

const BLOCKED_DOMAINS = [
  "reddit.com",
  "linkedin.com",
  "facebook.com",
  "fb.com",
  "instagram.com",
  "threads.net",
  "x.com",
  "twitter.com",
  "pinterest.com",
  "tiktok.com",
  "discord.com",
  "discord.gg"
];

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/\.$/, "");
  if (
    !lower ||
    lower === "localhost" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(lower) ||
    lower.includes(":")
  ) {
    return true;
  }
  return BLOCKED_DOMAINS.some(domain => lower === domain || lower.endsWith(`.${domain}`));
}

export function validateBotTarget(platformId: string, urlOrPath: string): { valid: boolean; normalized: string; error?: string } {
  const raw = String(urlOrPath || "").trim();
  if (!raw || raw.length > 1000) {
    return { valid: false, normalized: "", error: "Target path is empty or too long." };
  }

  if (platformId === "discourse") {
    const cleaned = raw.replace(/^https?:\/\//i, "").split("/")[0].toLowerCase();
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleaned) || isPrivateOrBlockedHost(cleaned)) {
      return { valid: false, normalized: "", error: `Blocked or invalid Discourse domain: ${raw}` };
    }
    return { valid: true, normalized: cleaned };
  }

  if (platformId === "rss") {
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      return { valid: false, normalized: "", error: `Invalid RSS URL: ${raw}` };
    }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || isPrivateOrBlockedHost(parsed.hostname)) {
      return { valid: false, normalized: "", error: `Blocked or non-HTTPS RSS URL: ${raw}` };
    }
    return { valid: true, normalized: parsed.toString() };
  }

  if (platformId === "quora") {
    const slug = raw.replace(/[^a-zA-Z0-9\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 100);
    if (!slug) {
      return { valid: false, normalized: "", error: "Invalid Quora topic slug." };
    }
    return { valid: true, normalized: slug };
  }

  return { valid: false, normalized: "", error: `Adding targets to ${platformId} is not supported.` };
}

export type BotDirectiveInput = {
  enablePlatforms?: string[];
  disablePlatforms?: string[];
  addTargets?: Array<{ platformId: string; name: string; urlOrPath: string }>;
  enableTargets?: string[];
  disableTargets?: string[];
  schedulerEnabled?: boolean;
  schedulerIntervalMinutes?: number;
};

export function applyBotDirective(currentConfig: any, directive: BotDirectiveInput): {
  config: any;
  changes: string[];
  rejected: string[];
} {
  const config = JSON.parse(JSON.stringify(currentConfig || { platforms: [] }));
  if (!Array.isArray(config.platforms)) config.platforms = [];

  const changes: string[] = [];
  const rejected: string[] = [];

  const ensurePlatform = (platformId: string) => {
    let plat = config.platforms.find((p: any) => p.platformId === platformId);
    if (!plat && (PAC_ALLOWED_PLATFORMS as readonly string[]).includes(platformId)) {
      const names: Record<string, string> = {
        hn: "Hacker News",
        stackexchange: "Stack Exchange (Workplace & Freelancing)",
        mastodon: "Mastodon Public Hashtags",
        discourse: "Discourse & Operations Forums",
        rss: "Industry Portals & RSS Feeds",
        quora: "Quora Topics",
        github: "GitHub Public Issues"
      };
      plat = {
        platformId,
        platformName: names[platformId] || platformId,
        isEnabled: false,
        scanFrequencyMinutes: 60,
        strategy: "scout",
        targets: []
      };
      config.platforms.push(plat);
    }
    return plat;
  };

  for (const rawId of Array.isArray(directive.enablePlatforms) ? directive.enablePlatforms : []) {
    const id = String(rawId || "").trim().toLowerCase();
    if (!(PAC_ALLOWED_PLATFORMS as readonly string[]).includes(id)) {
      rejected.push(`Platform "${id}" is not permitted for autonomous enabling.`);
      continue;
    }
    const plat = ensurePlatform(id);
    if (plat && !plat.isEnabled) {
      plat.isEnabled = true;
      changes.push(`Enabled platform ${plat.platformName || id}`);
    }
  }

  for (const rawId of Array.isArray(directive.disablePlatforms) ? directive.disablePlatforms : []) {
    const id = String(rawId || "").trim().toLowerCase();
    const plat = config.platforms.find((p: any) => p.platformId === id);
    if (plat && plat.isEnabled) {
      plat.isEnabled = false;
      changes.push(`Disabled platform ${plat.platformName || id}`);
    }
  }

  for (const targetInput of Array.isArray(directive.addTargets) ? directive.addTargets.slice(0, 10) : []) {
    const platformId = String(targetInput?.platformId || "").trim().toLowerCase();
    const name = String(targetInput?.name || "").trim().slice(0, 120);
    const check = validateBotTarget(platformId, String(targetInput?.urlOrPath || ""));
    if (!check.valid) {
      rejected.push(check.error || "Invalid target.");
      continue;
    }
    const plat = ensurePlatform(platformId);
    if (!plat) {
      rejected.push(`Platform "${platformId}" not found.`);
      continue;
    }
    plat.targets = Array.isArray(plat.targets) ? plat.targets : [];
    const existing = plat.targets.find((t: any) =>
      String(t.urlOrPath || "").toLowerCase() === check.normalized.toLowerCase()
    );
    if (existing) {
      if (!existing.isEnabled) {
        existing.isEnabled = true;
        changes.push(`Re-enabled target "${existing.name}" on ${platformId}`);
      }
      continue;
    }
    plat.targets.push({
      id: `pac-${platformId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: name || check.normalized,
      urlOrPath: check.normalized,
      isEnabled: true
    });
    if (!plat.isEnabled) plat.isEnabled = true;
    changes.push(`Added target "${name || check.normalized}" (${check.normalized}) to ${platformId}`);
  }

  const toggleTargets = (queries: string[] | undefined, enable: boolean) => {
    for (const rawQ of Array.isArray(queries) ? queries : []) {
      const q = String(rawQ || "").trim().toLowerCase();
      if (!q) continue;
      for (const plat of config.platforms) {
        for (const t of Array.isArray(plat.targets) ? plat.targets : []) {
          if (String(t.id || "").toLowerCase() === q || String(t.name || "").toLowerCase().includes(q)) {
            if (t.isEnabled !== enable) {
              t.isEnabled = enable;
              changes.push(`${enable ? "Enabled" : "Disabled"} target "${t.name}"`);
            }
          }
        }
      }
    }
  };

  toggleTargets(directive.enableTargets, true);
  toggleTargets(directive.disableTargets, false);

  if (typeof directive.schedulerEnabled === "boolean" && config.schedulerEnabled !== directive.schedulerEnabled) {
    config.schedulerEnabled = directive.schedulerEnabled;
    changes.push(`${directive.schedulerEnabled ? "Enabled" : "Paused"} background scheduler`);
  }

  if (typeof directive.schedulerIntervalMinutes === "number" && Number.isFinite(directive.schedulerIntervalMinutes)) {
    const clamped = Math.max(15, Math.min(1440, Math.trunc(directive.schedulerIntervalMinutes)));
    if (config.schedulerIntervalMinutes !== clamped) {
      config.schedulerIntervalMinutes = clamped;
      changes.push(`Set scheduler interval to ${clamped} minutes`);
    }
  }

  return { config, changes, rejected };
}

export function summarizeBotConfigForPrompt(config: any): string {
  const platforms = Array.isArray(config?.platforms) ? config.platforms : [];
  const lines = platforms.map((p: any) => {
    const targets = Array.isArray(p.targets) ? p.targets : [];
    const activeTargets = targets.filter((t: any) => t.isEnabled).map((t: any) => t.name || t.urlOrPath);
    return `- ${p.platformId} (${p.platformName}): ${p.isEnabled ? "ENABLED" : "DISABLED"}${targets.length ? ` | active targets (${activeTargets.length}/${targets.length}): ${activeTargets.slice(0, 8).join(", ")}` : ""}`;
  });
  return `Scheduler: ${config?.schedulerEnabled ? `ON (every ${config?.schedulerIntervalMinutes || 60}m)` : "OFF"}\n${lines.join("\n")}`;
}
