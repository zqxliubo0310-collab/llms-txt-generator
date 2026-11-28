import { lookup } from "node:dns/promises";
import { BlockList, isIP, type LookupFunction } from "node:net";

import { BLOCKED_ADDRESS_MESSAGE } from "@/lib/constants";
import { CrawlError } from "@/lib/errors";

const blockList = new BlockList();

// Loopback, link-local (including cloud metadata), private, CGNAT,
// documentation, multicast, and reserved ranges.
blockList.addSubnet("0.0.0.0", 8, "ipv4");
blockList.addSubnet("10.0.0.0", 8, "ipv4");
blockList.addSubnet("100.64.0.0", 10, "ipv4");
blockList.addSubnet("127.0.0.0", 8, "ipv4");
blockList.addSubnet("169.254.0.0", 16, "ipv4");
blockList.addSubnet("172.16.0.0", 12, "ipv4");
blockList.addSubnet("192.0.0.0", 24, "ipv4");
blockList.addSubnet("192.0.2.0", 24, "ipv4");
blockList.addSubnet("192.168.0.0", 16, "ipv4");
blockList.addSubnet("198.18.0.0", 15, "ipv4");
blockList.addSubnet("198.51.100.0", 24, "ipv4");
blockList.addSubnet("203.0.113.0", 24, "ipv4");
blockList.addSubnet("224.0.0.0", 4, "ipv4");
blockList.addAddress("255.255.255.255", "ipv4");
blockList.addAddress("::", "ipv6");
blockList.addAddress("::1", "ipv6");
blockList.addSubnet("fc00::", 7, "ipv6");
blockList.addSubnet("fe80::", 10, "ipv6");
blockList.addSubnet("2001:db8::", 32, "ipv6");

const BLOCKED_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
]);

const BLOCKED_SUFFIXES = [".localhost", ".local", ".localdomain", ".internal"];

export function bareHostname(hostname: string): string {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") && host.endsWith("]")) return host.slice(1, -1);
  return host;
}

export function isBlockedHostname(hostname: string): boolean {
  const host = bareHostname(hostname);
  if (!host) return true;
  if (BLOCKED_HOSTS.has(host)) return true;
  return BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function isBlockedIp(address: string): boolean {
  const ip = bareHostname(address);
  if (ip.startsWith("::ffff:")) {
    const mapped = ip.slice("::ffff:".length);
    if (isIP(mapped) === 4) return blockList.check(mapped, "ipv4");
  }
  const family = isIP(ip);
  if (family === 4) return blockList.check(ip, "ipv4");
  if (family === 6) return blockList.check(ip, "ipv6");
  return true;
}

function prependScheme(value: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
  if (/^[\w.-]+\.[a-z]{2,}(?:[/?#:][^\s]*)?$/i.test(value)) return `https://${value}`;
  return value;
}

export function parsePublicUrl(input: string): URL {
  const trimmed = input.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) {
    throw new CrawlError(
      "invalid_url",
      "Enter a full URL starting with http:// or https://.",
    );
  }

  let url: URL;
  try {
    url = new URL(prependScheme(trimmed));
  } catch {
    throw new CrawlError(
      "invalid_url",
      "Enter a full URL starting with http:// or https://.",
    );
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new CrawlError(
      "invalid_url",
      "Enter a full URL starting with http:// or https://.",
    );
  }
  if (url.username || url.password) {
    throw new CrawlError(
      "blocked",
      "URLs with a username or password are not allowed.",
    );
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new CrawlError("invalid_url", "Only ports 80 and 443 are supported.");
  }

  const host = bareHostname(url.hostname);
  if (!host || /^\d+$/.test(host) || isBlockedHostname(host)) {
    throw new CrawlError("blocked", BLOCKED_ADDRESS_MESSAGE);
  }
  if (isIP(host)) {
    if (isBlockedIp(host)) throw new CrawlError("blocked", BLOCKED_ADDRESS_MESSAGE);
  } else if (!host.includes(".")) {
    throw new CrawlError(
      "invalid_url",
      "Enter a public website URL, including the domain.",
    );
  }

  url.hash = "";
  return url;
}

export async function assertResolvesPublic(hostname: string): Promise<void> {
  const host = bareHostname(hostname);
  if (!host || isBlockedHostname(host)) {
    throw new CrawlError("blocked", BLOCKED_ADDRESS_MESSAGE);
  }
  if (isIP(host)) {
    if (isBlockedIp(host)) throw new CrawlError("blocked", BLOCKED_ADDRESS_MESSAGE);
    return;
  }

  let records: { address: string; family: number }[];
  try {
    records = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new CrawlError("network", "That host name could not be resolved.");
  }
  if (records.length === 0 || records.some((record) => isBlockedIp(record.address))) {
    throw new CrawlError("blocked", BLOCKED_ADDRESS_MESSAGE);
  }
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | { address: string; family: number }[],
  family?: number,
) => void;

export const safeLookup: LookupFunction = (hostname, options, callback) => {
  const cb = (typeof options === "function" ? options : callback) as LookupCallback | undefined;
  if (!cb) return;

  const family =
    typeof options === "object" && options && "family" in options
      ? Number(options.family) || 0
      : 0;
  const all =
    typeof options === "object" && options !== null && "all" in options && Boolean(options.all);

  void lookup(hostname, { all: true, verbatim: true })
    .then((records) => {
      const matched =
        family === 4 || family === 6
          ? records.filter((record) => record.family === family)
          : records;
      if (matched.length === 0 || matched.some((record) => isBlockedIp(record.address))) {
        const error = new Error("Refusing to connect to a non-public address") as NodeJS.ErrnoException;
        error.code = "EBLOCKED";
        cb(error, "", 0);
        return;
      }
      if (all) {
        cb(null, matched, 0);
        return;
      }
      const first = matched[0];
      cb(null, first.address, first.family);
    })
    .catch((error: NodeJS.ErrnoException) => {
      cb(error, "", 0);
    });
};
