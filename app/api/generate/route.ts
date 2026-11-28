import { NextRequest } from "next/server";

import { generateFromSite } from "@/lib/generate";

export const maxDuration = 60;

const hits = new Map<string, number[]>();

function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") ?? "unknown";
}

function allowRequest(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((stamp) => now - stamp < 60_000);
  if (recent.length >= 8) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

export async function POST(request: NextRequest) {
  if (!allowRequest(clientIp(request))) {
    return Response.json(
      {
        ok: false,
        error: "Too many generation requests from this network. Wait a minute and try again.",
      },
      { status: 429, headers: { "cache-control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { ok: false, error: "The request body must be JSON with a url field." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const url =
    typeof body === "object" && body !== null && "url" in body && typeof body.url === "string"
      ? body.url
      : "";
  if (!url.trim()) {
    return Response.json(
      { ok: false, error: "Enter a full URL starting with http:// or https://." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  try {
    const result = await generateFromSite(url);
    if (!result.ok) {
      const status = result.code === "invalid_url" || result.code === "blocked" ? 400 : 422;
      return Response.json(
        { ok: false, code: result.code, error: result.error },
        { status, headers: { "cache-control": "no-store" } },
      );
    }
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("generate failed", error);
    return Response.json(
      { ok: false, error: "The crawl failed before a file could be written." },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
}
