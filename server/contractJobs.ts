import { cleanHtmlAndCdata, MAX_POST_AGE_MS, scrapeHackerNewsComments, scrapeRedditPublicJSON, createSubrequestBudget } from "./scrapers";

export type ContractWorkSignal = {
  id: string;
  title: string;
  company: string;
  source: string;
  sourceUrl: string;
  applicationUrl: string;
  postedAt: string;
  employmentType: string;
  location: string;
  compensation: string;
  description: string;
};

type SourceResult = { source: string; jobs: ContractWorkSignal[]; error?: string };

const contractTerms = /\b(contract(?:or|ing)?|freelance|freelancer|project[- ]based|fixed[- ]price|short[- ]term|part[- ]time)\b/i;
const developerTerms = /\b(software|full[- ]?stack|front[- ]end|back[- ]end|web|mobile|app|application|react|typescript|javascript|node(?:\.js)?|python|AI|automation|API|engineer|developer|programmer|voice agent)\b/i;
const hiringTerms = /\b(hiring|hire|looking for|seeking|need(?:ing)?|join our|contract opportunity|project available|paid project)\b/i;
const contractOnly = /\b(contract|contractor|freelance|freelancer|project[- ]based|fixed[- ]price|short[- ]term|part[- ]time)\b/i;
const cacheTtlMs = 60 * 60 * 1000;
const sourceCache = new Map<string, { fetchedAt: number; jobs: ContractWorkSignal[] }>();
let lastRemotiveFetchAt = 0;

const isFresh = (timestamp: number) => Number.isFinite(timestamp)
  && Date.now() - timestamp >= 0
  && Date.now() - timestamp <= MAX_POST_AGE_MS;

function normalizeJob(input: Partial<ContractWorkSignal> & { id: string; title: string; description: string }): ContractWorkSignal {
  const postedAt = input.postedAt && Number.isFinite(Date.parse(input.postedAt))
    ? new Date(input.postedAt).toISOString()
    : new Date().toISOString();
  return {
    id: input.id,
    title: cleanHtmlAndCdata(input.title).slice(0, 240),
    company: cleanHtmlAndCdata(input.company || "Not stated").slice(0, 160),
    source: input.source || "Unknown source",
    sourceUrl: input.sourceUrl || "",
    applicationUrl: input.applicationUrl || input.sourceUrl || "",
    postedAt,
    employmentType: input.employmentType || "Contract type stated in listing",
    location: cleanHtmlAndCdata(input.location || "Not stated").slice(0, 180),
    compensation: cleanHtmlAndCdata(input.compensation || "Not stated").slice(0, 160),
    description: cleanHtmlAndCdata(input.description).slice(0, 5000)
  };
}

function getCached(source: string): ContractWorkSignal[] | null {
  const entry = sourceCache.get(source);
  const ttl = source === "Remotive" ? 8 * 60 * 60 * 1000 : cacheTtlMs;
  if (!entry || Date.now() - entry.fetchedAt >= ttl) return null;
  return entry.jobs;
}

function setCached(source: string, jobs: ContractWorkSignal[]) {
  sourceCache.set(source, { fetchedAt: Date.now(), jobs });
}

async function scanHackerNews(): Promise<SourceResult> {
  const source = "Hacker News";
  const cached = getCached(source);
  if (cached) return { source, jobs: cached };
  try {
    const budget = createSubrequestBudget(3);
    const posts = await scrapeHackerNewsComments("", "Contract Software Development", [
      "freelance developer",
      "contract developer",
      "looking to hire developer"
    ], budget);
    const jobs = posts.flatMap((post: any) => {
      const text = String(post.text || "");
      const timestamp = Number(post.timestamp);
      if (!isFresh(timestamp) || !contractTerms.test(text) || !developerTerms.test(text) || !hiringTerms.test(text)) return [];
      return [normalizeJob({
        id: post.id,
        title: post.title || "Contract software development opportunity",
        company: "See original Hacker News post",
        source,
        sourceUrl: post.sourceUrl,
        applicationUrl: post.sourceUrl,
        postedAt: new Date(timestamp).toISOString(),
        employmentType: "Contract / freelance (from post text)",
        location: "See original post",
        description: text
      })];
    });
    setCached(source, jobs);
    return { source, jobs };
  } catch (error: any) {
    return { source, jobs: [], error: error?.message || "Hacker News scan failed." };
  }
}

async function scanReddit(): Promise<SourceResult> {
  const source = "Reddit";
  const cached = getCached(source);
  if (cached) return { source, jobs: cached };
  try {
    const budget = createSubrequestBudget(8);
    const posts = await scrapeRedditPublicJSON(
      "",
      "Contract Software Development",
      ["freelance developer", "contract software developer"],
      budget
    );
    const jobs = posts.flatMap((post: any) => {
      const text = String(post.text || "");
      const timestamp = Number(post.timestamp);
      if (!isFresh(timestamp) || !contractTerms.test(text) || !developerTerms.test(text) || !hiringTerms.test(text)) return [];
      return [normalizeJob({
        id: post.id,
        title: post.title || "Contract software development opportunity",
        company: post.author || "See original Reddit post",
        source,
        sourceUrl: post.sourceUrl,
        applicationUrl: post.sourceUrl,
        postedAt: new Date(timestamp).toISOString(),
        employmentType: "Contract / freelance (from post text)",
        location: "See original post",
        description: text
      })];
    });
    setCached(source, jobs);
    return { source, jobs };
  } catch (error: any) {
    return { source, jobs: [], error: error?.message || "Reddit scan failed." };
  }
}

async function scanRemoteOk(): Promise<SourceResult> {
  const source = "Remote OK";
  const cached = getCached(source);
  if (cached) return { source, jobs: cached };
  try {
    const response = await fetch("https://remoteok.com/api", {
      headers: { "Accept": "application/json", "User-Agent": "LandFirstClient/1.0" }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: any = await response.json();
    const jobs = (Array.isArray(data) ? data : []).flatMap((item: any) => {
      if (!item?.id || !item.position || !item.url) return [];
      const description = `${item.position}\n${item.description || ""}`;
      const timestamp = Date.parse(item.date || "");
      if (!isFresh(timestamp) || !contractOnly.test(`${item.position} ${item.tags || ""} ${description}`) || !developerTerms.test(description)) return [];
      return [normalizeJob({
        id: `remoteok-${item.id}`,
        title: item.position,
        company: item.company || "Not stated",
        source,
        sourceUrl: item.url,
        applicationUrl: item.url,
        postedAt: new Date(timestamp).toISOString(),
        employmentType: "Contract / freelance (from listing text)",
        location: item.location || "Remote; check listing for restrictions",
        compensation: [item.salary_min, item.salary_max].filter(Boolean).join("–") || "Not stated",
        description
      })];
    });
    setCached(source, jobs);
    return { source, jobs };
  } catch (error: any) {
    return { source, jobs: [], error: error?.message || "Remote OK scan failed." };
  }
}

async function scanHimalayas(): Promise<SourceResult> {
  const source = "Himalayas";
  const cached = getCached(source);
  if (cached) return { source, jobs: cached };
  try {
    const params = new URLSearchParams({ q: "developer", employment_type: "Contractor,Temporary", sort: "recent", page: "1" });
    const response = await fetch(`https://himalayas.app/jobs/api/search?${params}`, {
      headers: { "Accept": "application/json", "User-Agent": "LandFirstClient/1.0" }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: any = await response.json();
    const jobs = (Array.isArray(data?.jobs) ? data.jobs : []).flatMap((item: any) => {
      const description = String(item.description || item.excerpt || "");
      const timestamp = Number(item.pubDate) * 1000;
      const expiry = Number(item.expiryDate) * 1000;
      if (!item?.guid || !item.title || !item.applicationLink || !isFresh(timestamp) || (Number.isFinite(expiry) && expiry > 0 && expiry < Date.now()) || !developerTerms.test(`${item.title} ${description}`)) return [];
      const jobUrl = `https://himalayas.app/jobs/${item.guid}`;
      return [normalizeJob({
        id: `himalayas-${item.guid}`,
        title: item.title,
        company: item.companyName || "Not stated",
        source,
        sourceUrl: jobUrl,
        applicationUrl: item.applicationLink,
        postedAt: new Date(timestamp).toISOString(),
        employmentType: item.employmentType || "Contractor",
        location: [...(item.locationRestrictions || []), ...(item.timezoneRestrictions || []).map((zone: string) => `UTC${zone}`)].join(", ") || "Remote; check listing for restrictions",
        compensation: item.minSalary || item.maxSalary
          ? `${item.currency || ""} ${item.minSalary ?? "?"}–${item.maxSalary ?? "?"} / ${item.salaryPeriod || "year"}`.trim()
          : "Not stated",
        description
      })];
    });
    setCached(source, jobs);
    return { source, jobs };
  } catch (error: any) {
    return { source, jobs: [], error: error?.message || "Himalayas scan failed." };
  }
}

async function scanRemotive(): Promise<SourceResult> {
  const source = "Remotive";
  const cached = getCached(source);
  if (cached) return { source, jobs: cached };
  // Remotive recommends at most four feed requests per day. This module-level guard caps it at one every eight hours.
  if (Date.now() - lastRemotiveFetchAt < 8 * 60 * 60 * 1000) return { source, jobs: [] };
  lastRemotiveFetchAt = Date.now();
  try {
    const params = new URLSearchParams({ category: "software-dev", limit: "100" });
    const response = await fetch(`https://remotive.com/api/remote-jobs?${params}`, {
      headers: { "Accept": "application/json", "User-Agent": "LandFirstClient/1.0" }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: any = await response.json();
    const jobs = (Array.isArray(data?.jobs) ? data.jobs : []).flatMap((item: any) => {
      const description = String(item.description || "");
      const timestamp = Date.parse(item.publication_date || "");
      const type = String(item.job_type || "");
      if (!item?.id || !item.title || !item.url || !/contract|freelance|part[_ -]?time/i.test(type) || !isFresh(timestamp) || !developerTerms.test(`${item.title} ${description}`)) return [];
      return [normalizeJob({
        id: `remotive-${item.id}`,
        title: item.title,
        company: item.company_name || "Not stated",
        source,
        sourceUrl: item.url,
        applicationUrl: item.url,
        postedAt: new Date(timestamp).toISOString(),
        employmentType: type,
        location: item.candidate_required_location || "Remote; check listing for restrictions",
        compensation: item.salary || "Not stated",
        description
      })];
    });
    setCached(source, jobs);
    return { source, jobs };
  } catch (error: any) {
    return { source, jobs: [], error: error?.message || "Remotive scan failed." };
  }
}

function toOpportunity(job: ContractWorkSignal) {
  const text = job.description || job.title;
  const skillMatches = (text.match(/\b(react|typescript|javascript|node|python|AI|automation|api|mobile|postgres|supabase|voice)\b/gi) || []).length;
  return {
    id: `contract-${job.id}`,
    title: job.title,
    author: job.company,
    sourcePlatform: job.source,
    sourceUrl: job.sourceUrl,
    originalSourceLink: job.sourceUrl,
    timestamp: job.postedAt,
    problemSummary: `${job.employmentType} software development opportunity${job.company && job.company !== "Not stated" ? ` with ${job.company}` : ""}.`,
    whoIsExperiencing: job.company,
    industry: "Software Development Contracts",
    evidence: text.slice(0, 700),
    painLevel: "Medium" as const,
    painLevelExplanation: "This is an active public contract listing; project urgency and budget are only as stated in the posting.",
    frequency: "One listed contract opportunity",
    currentSolutions: "See the original listing for the team's current approach and requirements.",
    possibleSolution: "Review the scope and apply through the listing's stated application path.",
    mvpIdea: "Not applicable to a contract listing.",
    difficulty: "Medium" as const,
    difficultyExplanation: "Confirm the required stack, scope, and schedule directly from the listing before applying.",
    willingnessToPay: job.compensation,
    opportunityScore: Math.min(95, 65 + Math.min(skillMatches, 6) * 4),
    responseDraft: "",
    suggestedQuestions: [],
    valueAdditionIdeas: [],
    classification: "contract_opportunity" as const,
    status: "New" as const,
    notes: `Type: ${job.employmentType}. Location: ${job.location}. Compensation: ${job.compensation}. Posted: ${job.postedAt}. Apply: ${job.applicationUrl}`,
    contractDetails: {
      employmentType: job.employmentType,
      location: job.location,
      compensation: job.compensation,
      applicationUrl: job.applicationUrl,
      postedAt: job.postedAt
    }
  };
}

export async function discoverContractWork(filters: { query?: string; location?: string } = {}) {
  const scans = await Promise.allSettled([scanHackerNews(), scanReddit(), scanRemoteOk(), scanHimalayas(), scanRemotive()]);
  const sourceResults: SourceResult[] = scans.map((result, index) => {
    const source = ["Hacker News", "Reddit", "Remote OK", "Himalayas", "Remotive"][index];
    return result.status === "fulfilled" ? result.value : { source, jobs: [], error: String(result.reason || "Source scan failed.") };
  });
  const seen = new Set<string>();
  const queryTerms = (filters.query || "").toLowerCase().split(/[^a-z0-9+#.]+/).filter(term => term.length >= 3);
  const locationTerms = (filters.location || "").toLowerCase().split(/[,/]+|\s+or\s+/).map(term => term.trim()).filter(Boolean);
  const jobs = sourceResults.flatMap(result => result.jobs).filter(job => {
    const text = `${job.title} ${job.description} ${job.employmentType}`.toLowerCase();
    if (queryTerms.length && !queryTerms.some(term => text.includes(term))) return false;
    if (locationTerms.length && !locationTerms.some(term => term === "remote" ? /remote|anywhere|worldwide/i.test(`${job.location} ${job.description}`) : `${job.location} ${job.description}`.toLowerCase().includes(term))) return false;
    const key = job.sourceUrl.toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt));
  return {
    success: sourceResults.some(result => !result.error),
    error: sourceResults.every(result => Boolean(result.error)) ? "Every contract-work source failed. Check the source errors and try again." : undefined,
    scannedAt: new Date().toISOString(),
    sources: sourceResults.map(({ source, jobs: sourceJobs, error }) => ({ source, count: sourceJobs.length, ...(error ? { error } : {}) })),
    listings: jobs,
    opportunities: jobs.map(toOpportunity)
  };
}
