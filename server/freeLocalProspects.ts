export const FREE_LOCAL_PROSPECT_CATEGORIES = [
  "HVAC contractor",
  "plumber",
  "roofer",
  "electrician",
  "landscaper",
  "dentist",
  "veterinary clinic",
  "chiropractor",
  "medical clinic",
  "hair salon",
  "medspa / beauty salon",
  "auto repair shop",
  "towing service",
  "locksmith",
  "law office",
  "real estate agency",
  "property management company",
  "cleaning service"
] as const;

export type FreeLocalProspectCategory = (typeof FREE_LOCAL_PROSPECT_CATEGORIES)[number];

const CATEGORY_QUERY_TERMS: Record<FreeLocalProspectCategory, string[]> = {
  "HVAC contractor": ["heating", "hvac", "air conditioning"],
  "plumber": ["plumbing", "plumber"],
  "roofer": ["roofing", "roofer"],
  "electrician": ["electrician", "electrical"],
  "landscaper": ["landscaping", "lawn"],
  "dentist": ["dentist", "dental"],
  "veterinary clinic": ["veterinary", "animal hospital"],
  "chiropractor": ["chiropractor", "chiropractic"],
  "medical clinic": ["clinic", "urgent care"],
  "hair salon": ["hair salon", "barber"],
  "medspa / beauty salon": ["beauty salon", "spa"],
  "auto repair shop": ["auto repair", "car repair"],
  "towing service": ["towing"],
  "locksmith": ["locksmith"],
  "law office": ["law", "attorney"],
  "real estate agency": ["real estate", "realtor"],
  "property management company": ["property management"],
  "cleaning service": ["cleaning"]
};

export type FreeLocalProspect = {
  placeId: string;
  name: string;
  category: string;
  address: string;
  osmUrl: string;
  mapsSearchUrl: string;
  websiteUrl: string | null;
  phone: string | null;
  openingHours: string | null;
};

export type FreeProspectResearchLink = {
  label: string;
  description: string;
  url: string;
};

export function buildFreeProspectResearchLinks(location: string, category: string): FreeProspectResearchLink[] {
  const cleanLocation = String(location || "").trim();
  const cleanCategory = String(category || "small business").trim();
  if (!cleanLocation) return [];

  const qIndeed = encodeURIComponent(`receptionist ${cleanCategory}`);
  const lIndeed = encodeURIComponent(cleanLocation);
  const qChamber = encodeURIComponent(`site:chamberofcommerce.com "${cleanCategory}" "${cleanLocation}"`);
  const qReviews = encodeURIComponent(`"${cleanCategory}" "${cleanLocation}" ("never answers" OR "voicemail" OR "call back" OR "front desk")`);
  const qBbb = encodeURIComponent(cleanCategory);
  const locBbb = encodeURIComponent(cleanLocation);

  return [
    {
      label: "Hiring Receptionist (Indeed)",
      description: "Businesses paying to hire a human front-desk receptionist already have budget and call volume.",
      url: `https://www.indeed.com/jobs?q=${qIndeed}&l=${lIndeed}`
    },
    {
      label: "Voicemail / Missed-Call Mentions",
      description: "Public search for customer complaints about unanswered calls, voicemail, or front-desk delays.",
      url: `https://www.google.com/search?q=${qReviews}`
    },
    {
      label: "Chamber of Commerce Directory",
      description: "Free local directory listings with business websites and phone numbers.",
      url: `https://www.google.com/search?q=${qChamber}`
    },
    {
      label: "BBB Local Business Directory",
      description: "Free Better Business Bureau directory filtered by trade and service area.",
      url: `https://www.bbb.org/search?find_text=${qBbb}&find_loc=${locBbb}`
    }
  ];
}

const NOMINATIM_ENDPOINT = "https://nominatim.openstreetmap.org/search";
const OSM_USER_AGENT = "LandFirstClient/1.0 (https://missedrevenue.org)";

function normalizeUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return null;
}

export const US_NATIONWIDE_METROS = [
  "Phoenix, AZ",
  "Charlotte, NC",
  "Tampa, FL",
  "Dallas, TX",
  "Atlanta, GA",
  "Denver, CO",
  "Austin, TX",
  "Nashville, TN"
] as const;

const NATIONWIDE_US_LOCATION_REGEX = /^(?:us|usa|u\.s\.?|united states|nationwide|national|all states|anywhere(?:\s+in\s+(?:the\s+)?(?:us|usa|u\.s\.?|united states))?)$/i;

export function resolveFreeProspectLocations(location: string): string[] {
  const trimmed = String(location || "").trim().slice(0, 120);
  if (!trimmed) return [];
  if (NATIONWIDE_US_LOCATION_REGEX.test(trimmed)) {
    const startIdx = new Date().getMinutes() % US_NATIONWIDE_METROS.length;
    return [
      US_NATIONWIDE_METROS[startIdx],
      US_NATIONWIDE_METROS[(startIdx + 2) % US_NATIONWIDE_METROS.length],
      US_NATIONWIDE_METROS[(startIdx + 4) % US_NATIONWIDE_METROS.length]
    ];
  }
  return [trimmed];
}

async function fetchNominatimAreaProspects(params: {
  area: string;
  category: string;
  terms: string[];
  maxResults: number;
  results: FreeLocalProspect[];
  seenIds: Set<string>;
  seenNames: Set<string>;
}) {
  const { area, category, terms, maxResults, results, seenIds, seenNames } = params;
  // Resolve city viewbox first so searches stay anchored around the requested service area
  let viewbox = "";
  try {
    const geoParams = new URLSearchParams({
      q: area,
      format: "jsonv2",
      limit: "1"
    });
    const geoRes = await fetch(`${NOMINATIM_ENDPOINT}?${geoParams}`, {
      headers: { "Accept": "application/json", "User-Agent": OSM_USER_AGENT },
      signal: AbortSignal.timeout(8_000)
    });
    if (geoRes.ok) {
      const geoData: any = await geoRes.json();
      const bbox = Array.isArray(geoData) && geoData[0]?.boundingbox;
      if (Array.isArray(bbox) && bbox.length === 4) {
        const [south, north, west, east] = bbox;
        viewbox = `${west},${north},${east},${south}`;
      }
    }
  } catch {
    // Proceed with direct location-qualified query if area lookup times out
  }

  const attempts: Array<{ q: string; bounded: boolean }> = [];
  for (const term of terms) {
    if (viewbox) {
      attempts.push({ q: term, bounded: true });
    }
    attempts.push({ q: `${term} ${area}`, bounded: false });
  }

  for (const attempt of attempts) {
    if (results.length >= maxResults) break;

    const queryParams = new URLSearchParams({
      q: attempt.q,
      format: "jsonv2",
      extratags: "1",
      addressdetails: "1",
      limit: String(Math.min(25, maxResults + 5))
    });
    if (viewbox) {
      queryParams.set("viewbox", viewbox);
      if (attempt.bounded) queryParams.set("bounded", "1");
    }

    const response = await fetch(`${NOMINATIM_ENDPOINT}?${queryParams}`, {
      headers: { "Accept": "application/json", "User-Agent": OSM_USER_AGENT },
      signal: AbortSignal.timeout(12_000)
    });

    if (!response.ok) {
      if (results.length > 0) break;
      throw new Error(`OpenStreetMap Nominatim request failed (HTTP ${response.status}).`);
    }

    const items: any = await response.json();
    if (!Array.isArray(items)) continue;

    for (const item of items) {
      if (results.length >= maxResults) break;
      const itemClass = String(item?.class || "").toLowerCase();
      if (itemClass === "boundary" || itemClass === "highway" || itemClass === "waterway" || itemClass === "place") {
        continue;
      }

      const name = String(item?.name || "").trim();
      if (!name) continue;

      const osmType = String(item?.osm_type || "node").toLowerCase();
      const osmId = String(item?.osm_id || item?.place_id || "");
      if (!osmId) continue;

      const placeId = `osm-${osmType}-${osmId}`;
      const normalizedName = name.toLowerCase();
      if (seenIds.has(placeId) || seenNames.has(normalizedName)) continue;

      const extra = item?.extratags && typeof item.extratags === "object" ? item.extratags : {};
      const phone = String(extra.phone || extra["contact:phone"] || "").trim() || null;
      const websiteUrl = normalizeUrl(extra.website || extra["contact:website"] || extra.url);
      const openingHours = String(extra.opening_hours || "").trim() || null;
      const address = String(item?.display_name || "").trim();

      seenIds.add(placeId);
      seenNames.add(normalizedName);

      results.push({
        placeId,
        name,
        category,
        address,
        osmUrl: `https://www.openstreetmap.org/${encodeURIComponent(osmType)}/${encodeURIComponent(osmId)}`,
        mapsSearchUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${address || area}`)}`,
        websiteUrl,
        phone,
        openingHours
      });
    }
  }
}

export async function scanFreeLocalProspects(input: {
  location: string;
  category: string;
  maxResults?: number;
}): Promise<{ results: FreeLocalProspect[]; researchLinks: FreeProspectResearchLink[] }> {
  const location = String(input.location || "").trim().slice(0, 120);
  const category = String(input.category || "").trim();
  if (location.length < 2) {
    throw new Error("A city, state, or service area is required.");
  }
  if (!FREE_LOCAL_PROSPECT_CATEGORIES.includes(category as FreeLocalProspectCategory)) {
    throw new Error("Choose an approved local business category.");
  }

  const requested = Number(input.maxResults);
  const maxResults = Number.isFinite(requested) ? Math.max(1, Math.min(25, Math.trunc(requested))) : 15;
  const terms = CATEGORY_QUERY_TERMS[category as FreeLocalProspectCategory] || [category];
  const areas = resolveFreeProspectLocations(location);

  const results: FreeLocalProspect[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const area of areas) {
    if (results.length >= maxResults) break;
    await fetchNominatimAreaProspects({
      area,
      category,
      terms,
      maxResults,
      results,
      seenIds,
      seenNames
    });
  }

  return {
    results,
    researchLinks: buildFreeProspectResearchLinks(areas[0] || location, category)
  };
}
