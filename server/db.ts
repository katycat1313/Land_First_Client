import path from "path";
import fs from "fs";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import { getFallbackSolutionOptions } from "../src/utils/solutionOptions";

dotenv.config();

// Cache initialization
export const memoryDBCache: Record<string, string> = {};

export class SimpleCache<T = any> {
  private cache = new Map<string, { value: T; expiry: number }>();
  private maxItems: number;

  constructor(maxItems = 300) {
    this.maxItems = maxItems;
  }

  set(key: string, value: T, ttlSeconds = 600): void {
    if (this.cache.size >= this.maxItems) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, {
      value,
      expiry: Date.now() + ttlSeconds * 1000
    });
  }

  get(key: string): T | null {
    const item = this.cache.get(key);
    if (!item) return null;
    if (Date.now() > item.expiry) {
      this.cache.delete(key);
      return null;
    }
    return item.value;
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }
}

export const apiCache = new SimpleCache<any>(200);

// File Path setup
export const DB_DIR = path.join(process.cwd(), "data");
export const DB_FILE = path.join(DB_DIR, "db.json");
export const BOT_CONFIG_FILE = path.join(DB_DIR, "bot-config.json");
export const ALERTS_FILE = path.join(DB_DIR, "alerts.json");
export const AGENT_MEMORY_FILE = path.join(DB_DIR, "agent-memory.json");
export const COMPUTER_LOGS_FILE = path.join(DB_DIR, "computer-logs.json");
export const SOCIAL_CAMPAIGNS_FILE = path.join(DB_DIR, "social-campaigns.json");

// Supabase Setup
let _supabaseInstance: any = null;
export function getSupabase() {
  if (_supabaseInstance) return _supabaseInstance;
  const workerEnv = (globalThis as any).__workerEnv || {};
  const env = (name: string) => process.env[name] || (typeof workerEnv[name] === "string" ? workerEnv[name] : undefined);
  const projectId = env("SUPABASE_PROJECT_ID");
  const url = env("SUPABASE_URL") || (projectId ? `https://${projectId}.supabase.co` : null);
  const key = env("SUPABASE_SECRET_KEY")
    || env("SUPABASE_SERVICE_ROLE_KEY")
    || env("SUPABASE_API_KEY")
    || env("SUPABASE_KEY")
    || env("SUPABASE_ANON_KEY");
  if (url && key) {
    _supabaseInstance = createClient(url, key, {
      auth: { persistSession: false }
    });
    console.log("[Supabase] 🔌 Connected. Persistent database integration is active!");
  }
  return _supabaseInstance;
}

// File system read/write wrappers
export function safeReadFile(filePath: string, defaultValue: string = ""): string {
  try {
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, "utf-8");
    }
  } catch (e) { }
  return memoryDBCache[filePath] || defaultValue;
}

export function safeWriteFile(filePath: string, content: string): void {
  memoryDBCache[filePath] = content;
  try {
    fs.writeFileSync(filePath, content, "utf-8");
  } catch (e) { }

  if (getSupabase()) {
    const syncPromise = syncToSupabase(filePath, content).catch(err => {
      console.error("[Supabase Background Sync Exception]:", err);
    });

    const ctx = (globalThis as any).__ctx;
    if (ctx && typeof ctx.waitUntil === "function") {
      try {
        ctx.waitUntil(syncPromise);
      } catch (err) {
        console.error("[Worker Context] Failed to register promise via ctx.waitUntil:", err);
      }
    } else {
      (globalThis as any).__pendingPromises = (globalThis as any).__pendingPromises || [];
      (globalThis as any).__pendingPromises.push(syncPromise);
    }
  }
}

export function saveToMemoryAndBackup(filePath: string, content: string): void {
  safeWriteFile(filePath, content);
}

// Real backup items for organic restoration (Strictly authentic empty array)
export const realHistoricalBackupPosts: any[] = [];

export { getFallbackSolutionOptions };

// Domain-Specific load/save functions
export const loadOpportunities = (): any[] => {
  const data = safeReadFile(DB_FILE, "[]");
  let list: any[] = [];
  try {
    list = JSON.parse(data);
  } catch (e) {
    list = [];
  }

  if (!Array.isArray(list) || list.length === 0) {
    return [];
  }

  // Filter out any legacy seed or simulated posts
  const fakeAuthors = new Set(["salon_owner_9", "taxpro_jenn", "boston_builder", "cargo_cultist", "clinic_op_manager"]);
  const authenticList = list.filter(opp => {
    if (!opp) return false;
    if (typeof opp.id === "string" && (opp.id.startsWith("seed-") || opp.id.startsWith("backup-"))) return false;
    if (fakeAuthors.has(opp.author)) return false;
    return true;
  });

  return authenticList.map(opp => {
    let updated = { ...opp };
    const backup = realHistoricalBackupPosts.find(b => b.sourceUrl === updated.sourceUrl || b.sourceUrl === updated.originalSourceLink);
    if (backup) {
      if (backup.id === "backup-reddit-1") updated.title = "Manual PDF entry";
      else if (backup.id === "backup-reddit-2") updated.title = "utility reimbursement workaround";
      else if (backup.id === "backup-reddit-3") updated.title = "scheduling / inventory sync";
      else if (backup.id === "backup-reddit-4") updated.title = "freight shipping rates Shopify";
      else if (backup.id === "backup-reddit-5") updated.title = "Sync schedules with home exercise software";
      else updated.title = backup.title;

      updated.fullPostText = backup.text;
    }
    if (!updated.fullPostText) {
      updated.fullPostText = updated.evidence || updated.problemSummary;
    }
    if (!updated.solutionOptions || updated.solutionOptions.length === 0) {
      updated.solutionOptions = getFallbackSolutionOptions(updated);
    }
    
    // Resolve timestamp for freshness window check
    let ts = updated.timestamp || updated.created_at || updated.createdAt;
    if (!ts && typeof updated.id === "string" && updated.id.startsWith("discovered-")) {
      const match = updated.id.match(/discovered-(\d+)-/);
      if (match) {
        ts = new Date(Number(match[1])).toISOString();
      }
    }
    updated.timestamp = ts || new Date().toISOString();

    return updated;
  });
};

export const saveOpportunities = (data: any[]) => {
  try {
    safeWriteFile(DB_FILE, JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Error writing database file:", error);
  }
};

export const defaultBotConfig = {
  schedulerEnabled: false,
  schedulerIntervalMinutes: 60,
  emailAlertsEnabled: false,
  alertRecipientEmail: process.env.ALERT_RECIPIENT_EMAIL || "upscaleyourbusiness.wv@gmail.com",
  minAlertScore: 75,
  platforms: [
    {
      platformId: "hn",
      platformName: "Hacker News",
      isEnabled: false,
      scanFrequencyMinutes: 60,
      strategy: "scout",
      targets: []
    },
    {
      platformId: "stackexchange",
      platformName: "Stack Exchange (Workplace & Freelancing)",
      isEnabled: true,
      scanFrequencyMinutes: 60,
      strategy: "scout",
      targets: []
    },
    {
      platformId: "mastodon",
      platformName: "Mastodon Public Hashtags",
      isEnabled: true,
      scanFrequencyMinutes: 60,
      strategy: "scout",
      targets: []
    },
    {
      platformId: "discourse",
      platformName: "Discourse & Operations Forums",
      isEnabled: true,
      scanFrequencyMinutes: 60,
      strategy: "targeted",
      targets: [
        { id: "discourse-1", name: "Make Operations Automation", urlOrPath: "community.make.com", isEnabled: true },
        { id: "discourse-2", name: "Webflow Agency & Integrations", urlOrPath: "discourse.webflow.com", isEnabled: true },
        { id: "discourse-3", name: "Bubble Custom App Builders", urlOrPath: "forum.bubble.io", isEnabled: true },
        { id: "discourse-4", name: "UiPath Process Automation", urlOrPath: "forum.uipath.com", isEnabled: true },
        { id: "discourse-5", name: "n8n Voice & Workflow Automation", urlOrPath: "community.n8n.io", isEnabled: true },
        { id: "discourse-6", name: "FreePBX Business Phone Systems", urlOrPath: "community.freepbx.org", isEnabled: true },
        { id: "discourse-7", name: "Asterisk Telephony & Voicemail", urlOrPath: "community.asterisk.org", isEnabled: true },
        { id: "discourse-8", name: "Square Appointments & Seller Forum", urlOrPath: "developer.squareup.com/forums", isEnabled: true },
        { id: "discourse-9", name: "SuiteCRM Operations Community", urlOrPath: "community.suitecrm.com", isEnabled: true },
        { id: "discourse-10", name: "ERPNext / Frappe Business Ops", urlOrPath: "discuss.frappe.io", isEnabled: true }
      ]
    },
    {
      platformId: "rss",
      platformName: "Industry Portals & RSS Feeds",
      isEnabled: true,
      scanFrequencyMinutes: 60,
      strategy: "scout",
      targets: [
        { id: "rss-1", name: "ContractorTalk Trade Forums", urlOrPath: "https://news.google.com/rss/search?q=site:contractortalk.com+estimating+OR+spreadsheet+OR+software+when:14d&hl=en-US&gl=US&ceid=US:en", isEnabled: true },
        { id: "rss-2", name: "BiggerPockets Property Management", urlOrPath: "https://news.google.com/rss/search?q=site:biggerpockets.com/forums+landlord+OR+tenant+manual+OR+software+when:14d&hl=en-US&gl=US&ceid=US:en", isEnabled: true },
        { id: "rss-3", name: "Shopify & Retail E-commerce", urlOrPath: "https://news.google.com/rss/search?q=site:community.shopify.com+workflow+OR+inventory+OR+shipping+when:14d&hl=en-US&gl=US&ceid=US:en", isEnabled: true },
        { id: "rss-4", name: "Small Business Trends Feed", urlOrPath: "https://smallbiztrends.com/feed/", isEnabled: true },
        { id: "rss-voice-1", name: "Voice Receptionist: Trades Missed Calls & Answering", urlOrPath: "https://news.google.com/rss/search?q=(%22missed+calls%22+OR+%22answering+service%22+OR+%22front+desk%22+OR+%22voicemail%22)+(hvac+OR+plumbing+OR+roofing+OR+contractor+OR+electrical)+when:14d&hl=en-US&gl=US&ceid=US:en", isEnabled: true },
        { id: "rss-voice-2", name: "Voice Receptionist: Dental, Medical & Vet Front Desk", urlOrPath: "https://news.google.com/rss/search?q=(%22front+desk%22+OR+%22receptionist%22+OR+%22missed+calls%22+OR+%22answering+service%22)+(dental+OR+clinic+OR+veterinary+OR+medspa+OR+chiropractic)+when:14d&hl=en-US&gl=US&ceid=US:en", isEnabled: true },
        { id: "rss-voice-3", name: "Voice Receptionist: Auto, Towing & Locksmith Calls", urlOrPath: "https://news.google.com/rss/search?q=(%22missed+calls%22+OR+%22answering+service%22+OR+%22after+hours%22+OR+%22receptionist%22)+(auto+repair+OR+towing+OR+locksmith+OR+landscaping+OR+cleaning)+when:14d&hl=en-US&gl=US&ceid=US:en", isEnabled: true },
        { id: "rss-voice-4", name: "Voice Receptionist: Law & Property Intake Calls", urlOrPath: "https://news.google.com/rss/search?q=(%22intake%22+OR+%22answering+service%22+OR+%22missed+calls%22+OR+%22after+hours%22)+(law+firm+OR+property+management+OR+real+estate)+when:14d&hl=en-US&gl=US&ceid=US:en", isEnabled: true },
        { id: "rss-voice-5", name: "Trade Forums: HVAC-Talk, ContractorTalk & LawnSite", urlOrPath: "https://news.google.com/rss/search?q=(site:hvac-talk.com+OR+site:contractortalk.com+OR+site:lawnsite.com)+(calls+OR+answering+OR+office+OR+scheduling+OR+customer)+when:14d&hl=en-US&gl=US&ceid=US:en", isEnabled: true },
        { id: "rss-voice-6", name: "Dentaltown & BiggerPockets Receptionist Pain", urlOrPath: "https://news.google.com/rss/search?q=(site:dentaltown.com+OR+site:biggerpockets.com/forums)+(receptionist+OR+%22front+desk%22+OR+calls+OR+answering+OR+voicemail)+when:14d&hl=en-US&gl=US&ceid=US:en", isEnabled: true }
      ]
    },
    {
      platformId: "quora",
      platformName: "Quora Topics",
      isEnabled: false,
      scanFrequencyMinutes: 60,
      strategy: "scout",
      targets: [
        { id: "quora-1", name: "Quora Small Business Feed", urlOrPath: "Small-Businesses", isEnabled: true },
        { id: "quora-2", name: "Quora Operations Management", urlOrPath: "Operations-Management", isEnabled: true }
      ]
    }
  ]
};

export const loadBotConfig = (): any => {
  const data = safeReadFile(BOT_CONFIG_FILE, "{}");
  let config: any = {};
  try {
    config = JSON.parse(data);
  } catch (e) {
    config = {};
  }
  if (config && Array.isArray(config.platforms)) {
    // Reddit's Data API requires a separate agreement for commercial use.
    // Remove legacy Reddit entries so old saved config cannot re-enable scraping.
    config.platforms = config.platforms.filter((platform: any) => platform.platformId !== "reddit");
    for (const defaultPlat of defaultBotConfig.platforms) {
      const existingPlat = config.platforms.find((p: any) => p.platformId === defaultPlat.platformId);
      if (!existingPlat) {
        config.platforms.push(defaultPlat);
      } else {
        for (const defaultTarget of defaultPlat.targets || []) {
          if (!existingPlat.targets?.some((t: any) => t.id === defaultTarget.id || t.urlOrPath === defaultTarget.urlOrPath)) {
            existingPlat.targets = existingPlat.targets || [];
            existingPlat.targets.push(defaultTarget);
          }
        }
      }
    }
    // The owner has explicitly opted out of Upwork. Keep stale saved RSS entries disabled.
    const rssPlatform = config.platforms.find((p: any) => p.platformId === "rss");
    for (const target of rssPlatform?.targets || []) {
      if (/upwork\.com/i.test(String(target.urlOrPath || "")) || /upwork/i.test(String(target.name || ""))) {
        target.isEnabled = false;
      }
    }
    return config;
  }
  return defaultBotConfig;
};

export const saveBotConfig = (data: any) => {
  safeWriteFile(BOT_CONFIG_FILE, JSON.stringify(data, null, 2));
};

export const loadAgentMemory = (): any => {
  try {
    return JSON.parse(safeReadFile(AGENT_MEMORY_FILE, "[]"));
  } catch (e) {
    return [];
  }
};

export const saveAgentMemory = (data: any) => {
  safeWriteFile(AGENT_MEMORY_FILE, JSON.stringify(data, null, 2));
};

export const loadSocialCampaigns = (): any[] => {
  try {
    const data = safeReadFile(SOCIAL_CAMPAIGNS_FILE, "[]");
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
};

export const saveSocialCampaigns = (data: any[]) => {
  saveToMemoryAndBackup(SOCIAL_CAMPAIGNS_FILE, JSON.stringify(data, null, 2));
};

export async function syncToSupabase(filePath: string, content: string) {
  const db = getSupabase();
  if (!db) return;

  try {
    const data = JSON.parse(content);
    if (filePath === DB_FILE) {
      if (Array.isArray(data)) {
        const dbOpps = data.map(o => ({
          id: o.id,
          title: o.title || "",
          author: o.author || null,
          source_platform: o.sourcePlatform || null,
          source_url: o.sourceUrl || o.originalSourceLink || null,
          classification: o.classification || "help_seeker",
          problem_summary: o.problemSummary || null,
          who_is_experiencing: o.whoIsExperiencing || null,
          industry: o.industry || null,
          evidence: o.evidence || null,
          pain_level: o.painLevel || null,
          pain_level_explanation: o.painLevelExplanation || null,
          frequency: o.frequency || null,
          current_solutions: o.currentSolutions || null,
          possible_solution: o.possibleSolution || null,
          mvp_idea: o.mvpIdea || null,
          difficulty: o.difficulty || null,
          difficulty_explanation: o.difficultyExplanation || null,
          willingness_to_pay: o.willingnessToPay || null,
          opportunity_score: o.opportunityScore || null,
          response_draft: o.responseDraft || null,
          suggested_questions: o.suggestedQuestions || [],
          value_addition_ideas: o.valueAdditionIdeas || [],
          status: o.status || "New",
          notes: o.notes || null,
          last_interaction: o.lastInteraction || null,
          last_reply: o.lastReply || null,
          contact_email: o.contactEmail || null,
          contact_phone: o.contactPhone || null,
          estimated_deal_value: o.estimatedDealValue || null,
          company_research: o.companyResearch || {},
          solution_options: o.solutionOptions || [],
          follow_up_sequences: o.followUpSequences || []
        }));

        if (dbOpps.length > 0) {
          // Deduplicate by source_url preserving newest
          const seenUrls = new Set<string>();
          const deduped: any[] = [];
          for (const item of dbOpps) {
            const key = item.source_url || item.id;
            if (!seenUrls.has(key)) {
              seenUrls.add(key);
              deduped.push(item);
            }
          }

          // Try upserting by source_url first, fallback to per-item upsert
          const { error: upsertErr } = await db.from("opportunities").upsert(deduped, { onConflict: "source_url" });
          if (upsertErr) {
            console.warn("[Supabase Batch Sync] Trying item-by-item upsert fallback:", upsertErr.message);
            for (const item of deduped) {
              const { error: singleErr } = await db.from("opportunities").upsert(item, { onConflict: "source_url" });
              if (singleErr) {
                await db.from("opportunities").upsert(item, { onConflict: "id" }).catch(() => {});
              }
            }
          }
        }
      }
    } else if (filePath === BOT_CONFIG_FILE) {
      const dbConfig = {
        id: "singleton",
        scheduler_enabled: data.schedulerEnabled ?? false,
        scheduler_interval_minutes: data.schedulerIntervalMinutes ?? 60,
        email_alerts_enabled: data.emailAlertsEnabled ?? false,
        alert_recipient_email: data.alertRecipientEmail || "upscaleyourbusiness.wv@gmail.com",
        min_alert_score: data.minAlertScore ?? 75,
        platforms: data.platforms || []
      };

      const { error } = await db.from("bot_config").upsert(dbConfig, { onConflict: "id" });
      if (error) console.error("[Supabase Sync Error] Bot Config:", error);
    } else if (filePath === ALERTS_FILE) {
      if (Array.isArray(data)) {
        const dbAlerts = data.map(a => ({
          id: a.id,
          timestamp: a.timestamp || new Date().toISOString(),
          recipient: a.recipient || null,
          subject: a.subject || null,
          body: a.body || null,
          opp_id: a.oppId || null,
          opp_title: a.oppTitle || null,
          opp_score: a.oppScore || null
        }));

        if (dbAlerts.length > 0) {
          const { error } = await db.from("alerts").upsert(dbAlerts, { onConflict: "id" });
          if (error) console.error("[Supabase Sync Error] Alerts:", error);
        }
      }
    } else if (filePath === AGENT_MEMORY_FILE) {
      if (Array.isArray(data.entries)) {
        const dbEntries = data.entries.map((e: any) => ({
          id: e.id || `entry-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          timestamp: e.timestamp || new Date().toISOString(),
          tag: e.tag || null,
          note: e.note || null,
          prospect: e.prospect || null
        }));

        if (dbEntries.length > 0) {
          const { error } = await db.from("agent_memory_entries").upsert(dbEntries, { onConflict: "id" });
          if (error) console.error("[Supabase Sync Error] Memory Entries:", error);
        }
      }

      if (Array.isArray(data.followUps)) {
        const dbTasks = data.followUps.map((t: any) => ({
          id: t.id || `task-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          task: t.task || "",
          completed: t.completed ?? false,
          timestamp: t.timestamp || new Date().toISOString()
        }));

        if (dbTasks.length > 0) {
          const { error } = await db.from("offline_tasks").upsert(dbTasks, { onConflict: "id" });
          if (error) console.error("[Supabase Sync Error] Offline Tasks:", error);
        }
      }
    }
  } catch (err: any) {
    console.error(`[Supabase Sync Exception] for ${path.basename(filePath)}:`, err.message || err);
  }
}

export async function syncSupabaseOnStartup() {
  const db = getSupabase();
  if (!db) return;

  console.log("[Supabase] 🔄 Synchronizing database tables with local cache...");
  try {
    const { data: dbOpps, error: oppsErr } = await db.from("opportunities").select("*");
    if (oppsErr) {
      console.error("[Supabase Startup Error] Failed to fetch opportunities:", oppsErr);
    } else if (dbOpps && dbOpps.length > 0) {
      const opps = dbOpps.map(o => ({
        id: o.id,
        title: o.title,
        author: o.author,
        sourcePlatform: o.source_platform,
        sourceUrl: o.source_url,
        classification: o.classification,
        problemSummary: o.problem_summary,
        whoIsExperiencing: o.who_is_experiencing,
        industry: o.industry,
        evidence: o.evidence,
        painLevel: o.pain_level,
        painLevelExplanation: o.pain_level_explanation,
        frequency: o.frequency,
        currentSolutions: o.current_solutions,
        possibleSolution: o.possible_solution,
        mvpIdea: o.mvp_idea,
        difficulty: o.difficulty,
        difficultyExplanation: o.difficulty_explanation,
        willingnessToPay: o.willingness_to_pay,
        opportunityScore: o.opportunity_score,
        responseDraft: o.response_draft,
        suggestedQuestions: o.suggested_questions || [],
        valueAdditionIdeas: o.value_addition_ideas || [],
        status: o.status,
        notes: o.notes,
        lastInteraction: o.last_interaction,
        lastReply: o.last_reply,
        contactEmail: o.contact_email,
        contactPhone: o.contact_phone,
        estimatedDealValue: o.estimated_deal_value,
        companyResearch: o.company_research || {},
        solutionOptions: o.solution_options || [],
        followUpSequences: o.follow_up_sequences || []
      }));
      memoryDBCache[DB_FILE] = JSON.stringify(opps, null, 2);
      try { fs.writeFileSync(DB_FILE, JSON.stringify(opps, null, 2), "utf-8"); } catch (e) { }
      console.log(`[Supabase Startup] Loaded ${opps.length} opportunities into memory.`);
    }

    const { data: dbConfigs, error: configErr } = await db.from("bot_config").select("*").eq("id", "singleton").single();
    if (configErr && configErr.code !== "PGRST116") {
      console.error("[Supabase Startup Error] Failed to fetch config:", configErr);
    } else if (dbConfigs) {
      const config = {
        schedulerEnabled: dbConfigs.scheduler_enabled,
        schedulerIntervalMinutes: dbConfigs.scheduler_interval_minutes,
        emailAlertsEnabled: dbConfigs.email_alerts_enabled,
        alertRecipientEmail: dbConfigs.alert_recipient_email,
        minAlertScore: dbConfigs.min_alert_score,
        platforms: dbConfigs.platforms || []
      };
      memoryDBCache[BOT_CONFIG_FILE] = JSON.stringify(config, null, 2);
      try { fs.writeFileSync(BOT_CONFIG_FILE, JSON.stringify(config, null, 2), "utf-8"); } catch (e) { }
      console.log("[Supabase Startup] Loaded bot configuration.");
    }

    const { data: dbAlerts, error: alertsErr } = await db.from("alerts").select("*").order("timestamp", { ascending: false });
    if (alertsErr) {
      console.error("[Supabase Startup Error] Failed to fetch alerts:", alertsErr);
    } else if (dbAlerts && dbAlerts.length > 0) {
      const alerts = dbAlerts.map(a => ({
        id: a.id,
        timestamp: a.timestamp,
        recipient: a.recipient,
        subject: a.subject,
        body: a.body,
        oppId: a.opp_id,
        oppTitle: a.opp_title,
        oppScore: a.opp_score
      }));
      memoryDBCache[ALERTS_FILE] = JSON.stringify(alerts, null, 2);
      try { fs.writeFileSync(ALERTS_FILE, JSON.stringify(alerts, null, 2), "utf-8"); } catch (e) { }
      console.log(`[Supabase Startup] Loaded ${alerts.length} historical alerts.`);
    }

    const { data: dbEntries, error: entriesErr } = await db.from("agent_memory_entries").select("*").order("timestamp", { ascending: false });
    const { data: dbTasks, error: tasksErr } = await db.from("offline_tasks").select("*").order("timestamp", { ascending: false });

    if (!entriesErr && !tasksErr && (dbEntries || dbTasks)) {
      const memory = {
        entries: (dbEntries || []).map((e: any) => ({
          id: e.id,
          timestamp: e.timestamp,
          tag: e.tag,
          note: e.note,
          prospect: e.prospect
        })),
        followUps: (dbTasks || []).map((t: any) => ({
          id: t.id,
          task: t.task,
          completed: t.completed,
          timestamp: t.timestamp
        }))
      };
      memoryDBCache[AGENT_MEMORY_FILE] = JSON.stringify(memory, null, 2);
      try { fs.writeFileSync(AGENT_MEMORY_FILE, JSON.stringify(memory, null, 2), "utf-8"); } catch (e) { }
      console.log(`[Supabase Startup] Loaded agent memory (${memory.entries.length} entries, ${memory.followUps.length} follow-ups).`);
    }
  } catch (err: any) {
    console.error("[Supabase Startup Sync Exception]:", err.message || err);
  }
}

// Initial directory check
try {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, "[]", "utf-8");
  }
} catch (err) {
  console.warn("⚠️ [Storage Warning] Running on a read-only filesystem (Cloudflare Workers). Fallback to in-memory caching.");
}
