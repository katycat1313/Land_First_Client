import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function waitForEndpoint(url: string, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (res.ok) return;
    } catch {
      // still starting
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Endpoint ${url} did not respond OK within ${timeoutMs}ms`);
}

function stopChild(child: ChildProcess | undefined): void {
  if (child && !child.killed) {
    child.kill();
  }
}

describe("Land First Client (missedrevenue.org) & Live Interview Assist handoff", () => {
  it("completes auth, prospect handoff, single-use token consume, and public lead validation quickly", async (t) => {
    const lfcRoot = process.cwd();
    const lfcTsx = path.join(lfcRoot, "node_modules", "tsx", "dist", "cli.mjs");
    const appPassword = "test-dashboard-password-999";
    const handoffKey = "shared-test-handoff-key-0123456789abcdef";

    // Prefer the real sibling Live-interview-assist server when present; fall back to a spec-accurate mock.
    const candidateLiaRoot = path.join(os.homedir(), "Documents", "Codex", "Live-interview-assist");
    const useRealLia =
      fs.existsSync(path.join(candidateLiaRoot, "server.ts")) &&
      fs.existsSync(path.join(candidateLiaRoot, "node_modules", "tsx", "dist", "cli.mjs"));

    const liaPort = await getFreePort();
    const liaBaseUrl = `http://127.0.0.1:${liaPort}`;

    if (useRealLia) {
      const liaChild = spawn(
        process.execPath,
        [path.join(candidateLiaRoot, "node_modules", "tsx", "dist", "cli.mjs"), path.join(candidateLiaRoot, "server.ts")],
        {
          cwd: candidateLiaRoot,
          env: {
            ...process.env,
            NODE_ENV: "production",
            PORT: String(liaPort),
            LIVE_ASSIST_HANDOFF_API_KEY: handoffKey,
          },
          stdio: ["ignore", "pipe", "pipe"],
        }
      );
      t.after(() => stopChild(liaChild));
      await waitForEndpoint(`${liaBaseUrl}/api/health`);
    } else {
      const tokens = new Map<string, unknown>();
      const mockServer = http.createServer(async (req, res) => {
        if (req.url === "/api/health" && req.method === "GET") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true, landFirstHandoffReady: true }));
          return;
        }
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");

        if (req.url === "/api/integrations/land-first/handoff" && req.method === "POST") {
          if (req.headers.authorization !== `Bearer ${handoffKey}`) {
            res.writeHead(401, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Invalid integration key." }));
            return;
          }
          const token = "mock-one-time-token-12345";
          tokens.set(token, body.prospect);
          res.writeHead(201, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ token, expiresInSeconds: 600 }));
          return;
        }
        if (req.url === "/api/integrations/land-first/consume" && req.method === "POST") {
          const prospect = tokens.get(body.token);
          if (!prospect) {
            res.writeHead(404, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Not found" }));
            return;
          }
          tokens.delete(body.token);
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ prospect }));
          return;
        }
        res.writeHead(404);
        res.end();
      });
      await new Promise<void>((resolve) => mockServer.listen(liaPort, "127.0.0.1", resolve));
      t.after(() => mockServer.close());
    }

    const lfcPort = await getFreePort();
    const lfcBaseUrl = `http://127.0.0.1:${lfcPort}`;
    const lfcChild = spawn(process.execPath, [lfcTsx, path.join(lfcRoot, "server.ts")], {
      cwd: lfcRoot,
      env: {
        ...process.env,
        NODE_ENV: "production",
        HOST: "127.0.0.1",
        PORT: String(lfcPort),
        APP_PASSWORD: appPassword,
        LIVE_ASSIST_BASE_URL: liaBaseUrl,
        LIVE_ASSIST_HANDOFF_API_KEY: handoffKey,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    t.after(() => stopChild(lfcChild));

    await waitForEndpoint(`${lfcBaseUrl}/api/auth/status`);

    // 1. Auth status & password verification
    const statusRes = await fetch(`${lfcBaseUrl}/api/auth/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as {
      required: boolean;
      configured: boolean;
      liveAssistHandoffReady: boolean;
    };
    assert.equal(statusJson.required, true);
    assert.equal(statusJson.configured, true);
    assert.equal(statusJson.liveAssistHandoffReady, true);

    const badAuthRes = await fetch(`${lfcBaseUrl}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "wrong-password" }),
    });
    assert.equal(badAuthRes.status, 401);

    const goodAuthRes = await fetch(`${lfcBaseUrl}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: appPassword }),
    });
    assert.equal(goodAuthRes.status, 200);

    // 2. Handoff route enforces APP_PASSWORD and validates prospect payload
    const unauthHandoffRes = await fetch(`${lfcBaseUrl}/api/integrations/live-assist/handoff`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prospect: { targetName: "Acme Plumbing" } }),
    });
    assert.equal(unauthHandoffRes.status, 401);

    const badProspectRes = await fetch(`${lfcBaseUrl}/api/integrations/live-assist/handoff`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-app-password": appPassword,
      },
      body: JSON.stringify({ prospect: { targetName: "   " } }),
    });
    assert.equal(badProspectRes.status, 400);

    // 3. Full cross-app handoff -> Live Assist consume -> one-time token replay check
    const prospectPayload = {
      targetName: "Acme HVAC & Plumbing",
      contactName: "Jordan Lee",
      contactRole: "Owner",
      phoneNumber: "555-0199",
      niche: "HVAC",
      companyOverview: "Reported problem: Missing inbound service calls after hours.",
      targetPersonas: ["Founder / CTO", "Operations Director"],
      sourcePlatform: "Inbound Audit Form (missedrevenue.org)",
      sourceUrl: "https://missedrevenue.org/#audit-form",
      sourceEvidence: "We miss 8-10 calls a week while techs are on roofs.",
      sourceTimestamp: "2026-12-07T12:00:00.000Z",
      coldCallOpening: "Hi Jordan, this is Kathleen Casto calling about missed inbound calls.",
      writtenMessage: "Thanks for requesting a revenue recovery audit.",
      diagnosticQuestions: ["How many calls go unanswered per week?"],
      recommendedOffer: "1-week focused sprint ($2,500 with 50% deposit)",
      keyPainPoints: ["Missed after-hours service calls"],
      callObjective: "Verify need and book a 10-minute demo callback.",
      buyerSignalsToListenFor: ["Direct questions about timeline or pricing"],
    };

    const handoffRes = await fetch(`${lfcBaseUrl}/api/integrations/live-assist/handoff`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-app-password": appPassword,
      },
      body: JSON.stringify({ prospect: prospectPayload }),
    });
    assert.equal(handoffRes.status, 201);
    const handoffBody = (await handoffRes.json()) as { handoffUrl: string };
    assert.ok(handoffBody.handoffUrl.startsWith(liaBaseUrl));

    const launchUrl = new URL(handoffBody.handoffUrl);
    const token = launchUrl.searchParams.get("handoff");
    assert.ok(token && token.length >= 16);

    const consumeRes = await fetch(`${liaBaseUrl}/api/integrations/land-first/consume`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    assert.equal(consumeRes.status, 200);
    const consumed = (await consumeRes.json()) as { prospect: typeof prospectPayload };
    assert.equal(consumed.prospect.targetName, "Acme HVAC & Plumbing");
    assert.equal(consumed.prospect.contactName, "Jordan Lee");
    assert.equal(consumed.prospect.phoneNumber, "555-0199");
    assert.equal(consumed.prospect.sourcePlatform, "Inbound Audit Form (missedrevenue.org)");

    const replayRes = await fetch(`${liaBaseUrl}/api/integrations/land-first/consume`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    assert.equal(replayRes.status, 404);

    // 4. Public missedrevenue.org lead form validation & honeypot protection
    const missingConsentRes = await fetch(`${lfcBaseUrl}/api/public/submit-lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessName: "Acme HVAC",
        contactName: "Jordan Lee",
        email: "jordan@example.com",
        primaryBottleneck: "Missing calls",
        consent: false,
      }),
    });
    assert.equal(missingConsentRes.status, 400);

    const invalidEmailRes = await fetch(`${lfcBaseUrl}/api/public/submit-lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        businessName: "Acme HVAC",
        contactName: "Jordan Lee",
        email: "not-an-email",
        primaryBottleneck: "Missing calls",
        consent: true,
      }),
    });
    assert.equal(invalidEmailRes.status, 400);

    const honeypotRes = await fetch(`${lfcBaseUrl}/api/public/submit-lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        website: "https://spam.example",
      }),
    });
    assert.equal(honeypotRes.status, 202);
  });
});
