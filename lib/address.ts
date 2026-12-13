import { BlockList, isIP } from "node:net";

// Addresses we never connect to: private, local, shared, reserved, documentation, multicast, and the IPv6 forms
// that carry an IPv4 address inside them.
const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001::", 32],
  ["2001:db8::", 32], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
] as const) blocked.addSubnet(net, bits, "ipv6");

export function isPrivate(ip: string) {
  const bare = ip.replace(/^\[|\]$/g, "").split("%")[0];
  const kind = isIP(bare);
  if (kind === 0) return true; // not an address we understand: refuse
  // An IPv4 address written as IPv6 (::ffff:...) is refused outright. It is kept out of the list above, because the
  // list would then match every plain IPv4 address too.
  if (kind === 6 && /^::ffff:/i.test(bare)) return true;
  return blocked.check(bare, kind === 4 ? "ipv4" : "ipv6");
}
