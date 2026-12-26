import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { ApiError } from "./errors";

const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const)
  blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [["::", 128], ["::1", 128], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const)
  blocked.addSubnet(net, bits, "ipv6");

/** Custom base URLs are fetched by our server, so block SSRF targets. */
export async function safeBaseUrl(raw: string): Promise<string> {
  let url: URL;
  try { url = new URL(raw); } catch { throw new ApiError("input", "Base URL tidak valid."); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
    throw new ApiError("input", "Base URL harus https tanpa username, query, atau fragment.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addresses.length) throw new ApiError("network", "Domain base URL tidak ditemukan.");
  // shortcut: DNS can change between this check and fetch (rebinding); pin the IP if you expose this beyond personal use.
  if (addresses.some(({ address }) => blocked.check(address, isIP(address) === 6 ? "ipv6" : "ipv4")))
    throw new ApiError("input", "Base URL mengarah ke jaringan privat dan ditolak.");
  return url.href.replace(/\/+$/, "");
}
