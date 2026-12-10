const PLACES_ENDPOINT = "https://places.googleapis.com/v1/places:searchText";

export const LOCAL_BUSINESS_CATEGORIES = [
  "HVAC contractor",
  "plumber",
  "roofer",
  "landscaper",
  "electrician",
  "real estate agency",
  "property management company",
  "marketing agency",
  "recruiting agency"
] as const;

type PlacesScanInput = {
  location: string;
  category: string;
  maxResults?: number;
};

// Results are displayed live with Google Maps attribution. Do not score, enrich,
// export, or persist Google Maps content outside the Places experience.
export type LocalBusinessSignal = {
  placeId: string;
  name: string;
  address: string;
  mapsUrl: string;
  websiteUrl: string | null;
  phone: string | null;
};

export async function scanGooglePlaces(input: PlacesScanInput): Promise<LocalBusinessSignal[]> {
  const workerEnv = (globalThis as any).__workerEnv || {};
  const apiKey = process.env.GOOGLE_MAPS_API_KEY || workerEnv.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API || workerEnv.GOOGLE_MAPS_API;
  if (!apiKey) throw new Error("GOOGLE_MAPS_API_KEY is not configured.");

  const location = String(input.location || "").trim().slice(0, 120);
  const category = String(input.category || "").trim();
  if (location.length < 2) throw new Error("A city, state, or service area is required.");
  if (!LOCAL_BUSINESS_CATEGORIES.includes(category as (typeof LOCAL_BUSINESS_CATEGORIES)[number])) {
    throw new Error("Choose an approved small-business category.");
  }

  const requested = Number(input.maxResults);
  const maxResultCount = Number.isFinite(requested) ? Math.max(1, Math.min(20, Math.trunc(requested))) : 10;
  const response = await fetch(PLACES_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": [
        "places.id",
        "places.displayName",
        "places.formattedAddress",
        "places.googleMapsUri",
        "places.websiteUri",
        "places.nationalPhoneNumber"
      ].join(",")
    },
    body: JSON.stringify({
      textQuery: `${category} in ${location}`,
      maxResultCount,
      languageCode: "en",
      regionCode: "US"
    }),
    signal: AbortSignal.timeout(15_000)
  });

  if (!response.ok) {
    throw new Error(`Google Places request failed (HTTP ${response.status}).`);
  }

  let data: any;
  try {
    data = await response.json();
  } catch {
    throw new Error("Google Places returned an unreadable response.");
  }

  return (Array.isArray(data.places) ? data.places : [])
    .filter((place: any) => typeof place?.id === "string" && place.id.length > 0)
    .map((place: any): LocalBusinessSignal => ({
      placeId: place.id,
      name: String(place.displayName?.text || "Unnamed business"),
      address: String(place.formattedAddress || ""),
      mapsUrl: String(place.googleMapsUri || `https://www.google.com/maps/search/?api=1&query_place_id=${encodeURIComponent(place.id)}`),
      websiteUrl: typeof place.websiteUri === "string" ? place.websiteUri : null,
      phone: typeof place.nationalPhoneNumber === "string" ? place.nationalPhoneNumber : null
    }));
}
