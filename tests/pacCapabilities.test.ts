import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyBotDirective, summarizeBotConfigForPrompt, validateBotTarget } from "../server/pacBotControl";
import {
  captureOpenClawScreenshot,
  configureOpenClawBridge,
  emergencyStopOpenClaw,
  executeOpenClawActions,
  getPublicOpenClawConfig,
  validateBridgeUrl,
  validateDesktopActions
} from "../server/openClawBridge";
import { GLOBAL_PAC_SYSTEM_PROMPT } from "../server/deepgram";
import { defaultBotConfig } from "../server/db";

describe("P.A.C. Bot Direction & OpenClaw Desktop Control", () => {
  it("validates public bot targets and rejects blocked/private hosts", () => {
    assert.equal(validateBotTarget("discourse", "https://community.n8n.io/c/help").valid, true);
    assert.equal(validateBotTarget("discourse", "community.n8n.io").normalized, "community.n8n.io");
    assert.equal(validateBotTarget("rss", "https://news.google.com/rss/search?q=hvac+missed+calls").valid, true);

    assert.equal(validateBotTarget("rss", "http://localhost:4000/feed").valid, false);
    assert.equal(validateBotTarget("rss", "https://reddit.com/r/smallbusiness.rss").valid, false);
    assert.equal(validateBotTarget("discourse", "facebook.com").valid, false);
  });

  it("directs bots safely via applyBotDirective and summarizes config", () => {
    const { config, changes, rejected } = applyBotDirective(defaultBotConfig, {
      enablePlatforms: ["hn", "mastodon", "reddit"],
      addTargets: [
        { platformId: "discourse", name: "n8n Community", urlOrPath: "community.n8n.io" },
        { platformId: "rss", name: "Voice Pain Feed", urlOrPath: "https://news.google.com/rss/search?q=missed+calls+when:14d" },
        { platformId: "rss", name: "Blocked Feed", urlOrPath: "https://linkedin.com/feed.rss" }
      ],
      schedulerIntervalMinutes: 5
    });

    const hn = config.platforms.find((p: any) => p.platformId === "hn");
    assert.equal(hn.isEnabled, true);
    assert.equal(config.schedulerIntervalMinutes, 15);
    assert.ok(changes.length >= 2);
    assert.ok(rejected.some(msg => /reddit/i.test(msg)));
    assert.ok(rejected.some(msg => /Blocked/i.test(msg)));

    const summary = summarizeBotConfigForPrompt(config);
    assert.ok(summary.includes("hn (Hacker News): ENABLED"));
  });

  it("validates OpenClaw bridge URLs and desktop mouse/keyboard actions", () => {
    assert.equal(validateBridgeUrl("http://127.0.0.1:4000/"), "http://127.0.0.1:4000");
    assert.equal(validateBridgeUrl("https://claw.example.com"), "https://claw.example.com");
    assert.throws(() => validateBridgeUrl("http://192.168.1.50:4000"), /https:\/\/ or http:\/\/localhost/i);

    const parsed = validateDesktopActions([
      { type: "move", x: 300, y: 450 },
      { type: "click", x: 300, y: 450 },
      { type: "type", text: "HVAC Charlotte NC" },
      { type: "hotkey", keys: ["ctrl", "a"] },
      { type: "press", key: "enter" },
      { type: "scroll", deltaY: -300 }
    ]);
    assert.equal(parsed.length, 6);

    assert.throws(() => validateDesktopActions([{ type: "click", x: -5, y: 100 }]), /coordinates/i);
    assert.throws(() => validateDesktopActions([{ type: "press", key: "rm -rf" }]), /unsupported key/i);
    assert.throws(() => validateDesktopActions(new Array(11).fill({ type: "wait", ms: 100 })), /At most 10/i);
  });

  it("blocks OpenClaw execution when disarmed and supports emergency stop", async () => {
    emergencyStopOpenClaw();
    assert.equal(getPublicOpenClawConfig().armed, false);

    await assert.rejects(() => executeOpenClawActions([{ type: "click", x: 10, y: 10 }]), /disarmed/i);
    await assert.rejects(() => captureOpenClawScreenshot(), /disarmed/i);

    const armedState = configureOpenClawBridge({ bridgeUrl: "http://127.0.0.1:4000", bridgeToken: "test-secret-token", armed: true });
    assert.equal(armedState.armed, true);
    assert.equal(armedState.hasToken, true);

    const stopped = emergencyStopOpenClaw();
    assert.equal(stopped.armed, false);
  });

  it("exposes bot-direction and OpenClaw tools in Deepgram GLOBAL_PAC_SYSTEM_PROMPT", () => {
    for (const toolName of [
      "get_bot_config",
      "direct_bots",
      "discover_opportunities",
      "scan_free_local_prospects",
      "openclaw_status",
      "openclaw_screenshot",
      "openclaw_mouse_keyboard"
    ]) {
      assert.ok(GLOBAL_PAC_SYSTEM_PROMPT.includes(toolName), `Expected ${toolName} in GLOBAL_PAC_SYSTEM_PROMPT`);
    }
  });
});
