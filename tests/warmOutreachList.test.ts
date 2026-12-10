import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { buildWarmOutreachList } from "../server/warmOutreachList";
import { GLOBAL_PAC_SYSTEM_PROMPT } from "../server/deepgram";

describe("Warm Outreach List Curation & Export", () => {
  it("filters junk/agencies/dismissed leads, prioritizes local contactable targets, and exports CSV/TXT", async () => {
    const opportunities = [
      {
        id: "opp-agency-noise",
        title: "Top 10 AI voice agent SaaS platforms you should resell",
        author: "SaaSBlogger",
        industry: "AI Agency",
        problemSummary: "Promo roundup comparing voice receptionist tools",
        classification: "solution_sharer",
        status: "Saved",
        opportunityScore: 95
      },
      {
        id: "opp-dismissed",
        title: "Need missed call text back for roofing crew",
        author: "RoofingCo",
        industry: "Roofing",
        problemSummary: "Missing afternoon calls while on roofs",
        sourceType: "pain_point",
        status: "Dismissed",
        opportunityScore: 88
      },
      {
        id: "opp-good-signal",
        title: "Losing emergency HVAC leads to voicemail after 5pm",
        author: "ComfortAir Charlotte",
        industry: "HVAC",
        problemSummary: "Small HVAC shop in Charlotte NC losing 4-5 urgent repair calls a night to voicemail.",
        sourcePlatform: "discourse",
        sourceUrl: "https://community.example.com/t/hvac-calls/1",
        contactEmail: "owner@comfortair-charlotte.example.com",
        location: "Charlotte, NC",
        status: "Saved",
        opportunityScore: 86
      }
    ];

    const localProspects = [
      {
        name: "Apex Plumbing & Drain",
        city: "Charlotte, NC",
        category: "Plumber",
        phone: "+1-704-555-0192",
        email: "dispatch@apexplumbing-charlotte.example.com",
        website: "https://apexplumbing-charlotte.example.com",
        openingHours: "Mo-Fr 07:00-17:00"
      },
      {
        name: "=CMD('calc')",
        city: "Charlotte, NC",
        category: "Locksmith",
        phone: "+1-704-555-0144"
      },
      {
        name: "Walgreen's Pharmacy #9912",
        city: "Charlotte, NC",
        category: "Pharmacy",
        phone: "+1-800-925-4733"
      }
    ];

    const result = await buildWarmOutreachList({
      opportunities,
      localProspects,
      offerFocus: "AI Voice Receptionist",
      maxItems: 10,
      enrichWebsites: false
    });

    assert.equal(result.totalReviewed, 6);
    assert.ok(result.skippedCount >= 2, "Expected agency roundup, dismissed lead, or big chain to be skipped");

    const names = result.warmList.map(i => i.businessName);
    assert.ok(names.includes("Apex Plumbing & Drain"));
    assert.ok(names.some(n => /ComfortAir/i.test(n)));
    assert.ok(!names.some(n => /SaaSBlogger|RoofingCo|Walgreen/i.test(n)));

    assert.ok(result.formattedQuickContacts.includes("Apex Plumbing & Drain"));
    assert.ok(result.formattedFullList.includes("dispatch@apexplumbing-charlotte.example.com"));

    // Verify CSV headers & formula-injection neutralization
    assert.ok(result.formattedCsv.startsWith("Business Name,Contact,Location,Industry,Warmth,Recommended Channel,Phone,Email"));
    assert.ok(result.formattedCsv.includes("\"'=CMD('calc')\"") || result.formattedCsv.includes("'=CMD('calc')"));
  });

  it("keeps Deepgram voice prompt and client/server schemas free of unsupported types", () => {
    assert.ok(GLOBAL_PAC_SYSTEM_PROMPT.includes("build_warm_outreach_list"));
    assert.ok(/blacklisted/i.test(GLOBAL_PAC_SYSTEM_PROMPT));

    const deepgramServerSrc = fs.readFileSync(path.resolve("server/deepgram.ts"), "utf8");
    const pacOverlaySrc = fs.readFileSync(path.resolve("src/components/PacOverlay.tsx"), "utf8");

    for (const [label, src] of [
      ["server/deepgram.ts", deepgramServerSrc],
      ["src/components/PacOverlay.tsx", pacOverlaySrc]
    ] as const) {
      assert.equal(/type:\s*["']integer["']/i.test(src), false, `${label} must not contain schema type: "integer"`);
      assert.ok(src.includes("build_warm_outreach_list"), `${label} must register build_warm_outreach_list`);
    }

    assert.equal(/name:\s*["']direct_bots["'][\s\S]{0,600}items:\s*\{\s*type:\s*["']object["']/.test(pacOverlaySrc), false);
    assert.equal(/name:\s*["']openclaw_mouse_keyboard["'][\s\S]{0,600}items:\s*\{\s*type:\s*["']object["']/.test(pacOverlaySrc), false);
    assert.ok(pacOverlaySrc.includes("isAssistantEchoTranscript"));
    assert.ok(pacOverlaySrc.includes("echoCancellation: true"));
  });
});
