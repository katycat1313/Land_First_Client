import fs from "fs";
import path from "path";
import { getSupabase } from "./db";

const localFile = path.join(process.cwd(), "data", "email-suppressions.json");
const isProductionRuntime = () => process.env.NODE_ENV === "production" || Boolean((globalThis as any).__workerEnv);

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function readLocalSuppressions(): string[] {
  try {
    const parsed = JSON.parse(fs.readFileSync(localFile, "utf8"));
    return Array.isArray(parsed) ? parsed.filter((email): email is string => typeof email === "string").map(normalizeEmail) : [];
  } catch (error: any) {
    if (error?.code === "ENOENT") return [];
    throw new Error("The local email suppression list could not be read.");
  }
}

export async function isEmailSuppressed(email: string): Promise<boolean> {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error("A recipient email is required.");
  const supabase = getSupabase();
  if (supabase) {
    const { data, error } = await supabase.from("email_suppressions").select("email").eq("email", normalized).maybeSingle();
    if (error) throw new Error("Email suppression storage is unavailable. Outreach was not sent.");
    return Boolean(data);
  }
  if (isProductionRuntime()) {
    throw new Error("Persistent email suppression storage is required in production. Outreach was not sent.");
  }
  return readLocalSuppressions().includes(normalized);
}

export async function suppressEmail(email: string, source: string): Promise<void> {
  const normalized = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error("A valid email address is required to record an opt-out.");
  const supabase = getSupabase();
  if (supabase) {
    const { error } = await supabase.from("email_suppressions").upsert({ email: normalized, source: source.slice(0, 100) }, { onConflict: "email" });
    if (error) throw new Error("Email suppression storage is unavailable. The opt-out could not be saved.");
    return;
  }
  if (isProductionRuntime()) throw new Error("Persistent email suppression storage is required in production.");
  const emails = new Set(readLocalSuppressions());
  emails.add(normalized);
  fs.mkdirSync(path.dirname(localFile), { recursive: true });
  fs.writeFileSync(localFile, JSON.stringify([...emails].sort(), null, 2), "utf8");
}
