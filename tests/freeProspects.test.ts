import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FREE_LOCAL_PROSPECT_CATEGORIES,
  buildFreeProspectResearchLinks,
  resolveFreeProspectLocations,
  scanFreeLocalProspects
} from "../server/freeLocalProspects";
import {
  createSubrequestBudget,
  scoreBuyerIntent,
  scrapeMastodonStatuses,
  scrapeStackExchange
} from "../server/scrapers";
import { defaultBotConfig } from "../server/db";

describe("Free Voice Receptionist Prospect Channels", () => {
  it("scores voice receptionist pain signals positively", () => {
    const { score, signals } = scoreBuyerIntent(
      "Our dental front desk is overwhelmed with missed calls and customers hate leaving voicemail after hours."
    );
    assert.ok(score >= 9, `Expected voice-pain score >= 9, got ${score}`);
    assert.ok(signals.some(s => s.startsWith("voice-pain:")), "Should detect voice-pain signals");
  });

  it("exposes free local prospect categories and external research shortcuts", () => {
    assert.ok(FREE_LOCAL_PROSPECT_CATEGORIES.includes("dentist"));
    assert.ok(FREE_LOCAL_PROSPECT_CATEGORIES.includes("auto repair shop"));
    assert.ok(FREE_LOCAL_PROSPECT_CATEGORIES.includes("HVAC contractor"));

    const nationwideMetros = resolveFreeProspectLocations("anywhere in the US");
    assert.equal(nationwideMetros.length, 3);
    assert.ok(nationwideMetros.every(m => /,\s*[A-Z]{2}$/.test(m)));

    const links = buildFreeProspectResearchLinks("Charlotte, NC", "plumber");
    assert.equal(links.length, 4);
    assert.ok(links.some(l => l.url.includes("indeed.com")));
    assert.ok(links.some(l => l.url.includes("chamberofcommerce.com")));
    assert.ok(links.some(l => l.url.includes("bbb.org")));
  });

  it("validates free local prospect inputs", async () => {
    await assert.rejects(
      () => scanFreeLocalProspects({ location: "", category: "plumber" }),
      /required/i
    );
    await assert.rejects(
      () => scanFreeLocalProspects({ location: "Charlotte, NC", category: "spaceship dealer" }),
      /approved/i
    );
  });

  it("fetches real free local business prospects from OpenStreetMap Nominatim", async () => {
    const { results, researchLinks } = await scanFreeLocalProspects({
      location: "Charlotte, NC",
      category: "dentist",
      maxResults: 5
    });
    assert.ok(Array.isArray(results));
    assert.ok(results.length > 0, "Expected live OpenStreetMap dentist results");
    assert.ok(results[0].osmUrl.startsWith("https://www.openstreetmap.org/"));
    assert.equal(researchLinks.length, 4);
  });

  it("fetches live Stack Exchange (workplace/freelancing) and Mastodon public tag signals", async () => {
    const seBudget = createSubrequestBudget(4);
    const seHits = await scrapeStackExchange("receptionist", "Voice Receptionist", ["phone"], seBudget);
    assert.ok(Array.isArray(seHits));

    const mastodonBudget = createSubrequestBudget(4);
    const mastodonHits = await scrapeMastodonStatuses("smallbusiness", "Voice Receptionist", undefined, mastodonBudget);
    assert.ok(Array.isArray(mastodonHits));
    assert.ok(mastodonHits.length > 0, "Expected live Mastodon #smallbusiness statuses");
  });

  it("includes free Voice Receptionist Discourse, StackExchange, Mastodon, and RSS sources in defaultBotConfig", () => {
    const ids = defaultBotConfig.platforms.map(p => p.platformId);
    assert.ok(ids.includes("stackexchange"));
    assert.ok(ids.includes("mastodon"));
    assert.ok(ids.includes("discourse"));
    assert.ok(ids.includes("rss"));

    const discourse = defaultBotConfig.platforms.find(p => p.platformId === "discourse");
    assert.ok(discourse?.targets.some(t => t.urlOrPath === "community.n8n.io"));
    assert.ok(discourse?.targets.some(t => t.urlOrPath === "community.freepbx.org"));

    const rss = defaultBotConfig.platforms.find(p => p.platformId === "rss");
    assert.ok(rss?.targets.some(t => t.id === "rss-voice-1"));
  });
});
