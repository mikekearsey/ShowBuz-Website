/**
 * Private page-view counter for the public site.
 * No cookies. No third-party tracker. IP addresses are not stored.
 * Unique visitors are a daily hash of IP + user-agent + date.
 */

const BOT_UA =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|pingdom|monitor|preview|headless|wget|curl|python-requests|scrapy|httpclient/i;

export function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function isBotUserAgent(userAgent: string): boolean {
  const ua = userAgent.trim();
  if (!ua) return true;
  return BOT_UA.test(ua);
}

export function isPublicVisitPath(pathname: string): boolean {
  if (!pathname.startsWith("/")) return false;
  if (pathname.startsWith("/admin")) return false;
  if (pathname.startsWith("/api")) return false;
  if (pathname.startsWith("/_next")) return false;
  if (pathname.includes(".")) return false;
  return true;
}

export function shouldCountWebsiteVisit(input: {
  method: string;
  pathname: string;
  userAgent: string;
  rsc: boolean;
  accept: string;
}): boolean {
  if (input.method !== "GET") return false;
  if (input.rsc) return false;
  if (!isPublicVisitPath(input.pathname)) return false;
  if (isBotUserAgent(input.userAgent)) return false;
  const accept = input.accept.toLowerCase();
  if (accept && !accept.includes("text/html") && !accept.includes("*/*")) {
    return false;
  }
  return true;
}

export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (forwarded) return forwarded;
  return headers.get("x-real-ip")?.trim() || "unknown";
}

export function websiteVisitSalt(): string {
  return process.env.WEBSITE_VISIT_SALT?.trim() ?? "";
}

export async function visitorHash(input: {
  ip: string;
  userAgent: string;
  day: string;
  salt?: string;
}): Promise<string | null> {
  const salt = (input.salt ?? websiteVisitSalt()).trim();
  if (!salt) return null;
  const raw = `${salt}\n${input.ip}\n${input.userAgent}\n${input.day}`;
  const bytes = new TextEncoder().encode(raw);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function recordWebsiteVisit(input: {
  day: string;
  visitorHash: string | null;
}): Promise<void> {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    ""
  ).replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!url || !key) return;
  try {
    await fetch(`${url}/rest/v1/rpc/record_website_page_view`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_day: input.day,
        p_visitor_hash: input.visitorHash,
      }),
    });
  } catch {
    // Counting must never block a page.
  }
}
