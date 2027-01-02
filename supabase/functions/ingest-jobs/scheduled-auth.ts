// The database signs the exact semantic request fields, not JSON formatting.
// Five-minute validity bounds replay; draft upserts and status checks are idempotent.
export function scheduledMessage(timestamp: string, input: {source?: string; action?: string; dryRun?: boolean}, nowSeconds: number) {
  if (!/^\d{10}$/.test(timestamp) || Math.abs(nowSeconds - Number(timestamp)) > 300 ||
      typeof input.dryRun !== "boolean" ||
      !((input.source === "jobicy" && ["import", "check-status"].includes(input.action ?? "")) ||
        (["smartrecruiters","lever","greenhouse"].includes(input.source ?? "") && input.action === "import"))) return null;
  return [timestamp, input.source, input.action, String(input.dryRun)].join(".");
}

export async function verifyScheduled(secret: string, timestamp: string, signature: string, input: {source?: string; action?: string; dryRun?: boolean}, nowSeconds = Math.floor(Date.now()/1000)) {
  const message = scheduledMessage(timestamp, input, nowSeconds);
  if (!message || !/^[0-9a-f]{64}$/i.test(signature) || !secret) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), {name:"HMAC", hash:"SHA-256"}, false, ["verify"]);
  const bytes = Uint8Array.from(signature.match(/../g)!, byte => parseInt(byte, 16));
  return crypto.subtle.verify("HMAC", key, bytes, new TextEncoder().encode(message));
}
