import { describe, expect, it, vi } from "vitest";
import { isPrivate } from "@/lib/address";

// Offline. The name lookup is faked; no real name is resolved.
const dns = vi.hoisted(() => ({ answer: [] as { address: string; family: number }[] }));
vi.mock("node:dns", () => ({
  lookup: (_h: string, _o: unknown, cb: (e: null, a: { address: string; family: number }[]) => void) => cb(null, dns.answer),
}));
const { safeLookup, PrivateAddress } = await import("@/lib/net-get");

describe("addresses we never connect to", () => {
  it.each([
    "10.1.2.3", "127.0.0.1", "0.0.0.0", "169.254.169.254", "172.16.0.1", "192.168.1.1", "100.100.100.200", "198.18.0.1",
    "224.0.0.1", "255.255.255.255", "::", "::1", "fe80::1", "fe90::1", "febf::1", "fec0::1", "fd00::1", "ff02::1",
    "::ffff:10.0.0.1", "64:ff9b::a9fe:a9fe", "2002:a00:1::", "[::1]", "fe80::1%en0", "not-an-address",
  ])("refuses %s", (ip) => expect(isPrivate(ip)).toBe(true));

  it.each(["93.184.216.34", "1.1.1.1", "2606:4700:4700::1111"])("allows %s", (ip) => expect(isPrivate(ip)).toBe(false));
});

describe("the lookup used as we connect", () => {
  const look = (all: boolean) =>
    new Promise<{ err: unknown; address: unknown }>((done) =>
      safeLookup("shop.example", { all } as never, ((err: unknown, address: unknown) => done({ err, address })) as never),
    );

  it("refuses when any address for the name is private", async () => {
    dns.answer = [{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.5", family: 4 }];
    expect((await look(false)).err).toBeInstanceOf(PrivateAddress);
    expect((await look(true)).err).toBeInstanceOf(PrivateAddress);
  });

  it("connects to a public address, in either form the caller asks for", async () => {
    dns.answer = [{ address: "93.184.216.34", family: 4 }];
    expect(await look(false)).toEqual({ err: null, address: "93.184.216.34" });
    expect(await look(true)).toEqual({ err: null, address: dns.answer });
  });
});
