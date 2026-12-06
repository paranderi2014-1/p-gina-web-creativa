import { describe, expect, it } from "vitest";
import { authenticateLiveUpgrade, validateLiveUpgrade } from "./live-relay.server";
import { signCsjDetailCode, verifyCsjDetailToken } from "./lexia-csj.server";

describe("live voice upgrade security", () => {
  it("rejects WebSocket upgrade requests without an Origin header", () => {
    const req = new Request("http://localhost:8080/api/live", {
      method: "GET",
      headers: { upgrade: "websocket" },
    });
    const rejected = validateLiveUpgrade(req);
    expect(rejected).toBeInstanceOf(Response);
    expect(rejected?.status).toBe(403);
  });

  it("rejects WebSocket upgrade requests from another origin", () => {
    const req = new Request("http://localhost:8080/api/live", {
      method: "GET",
      headers: { origin: "https://evil.example", upgrade: "websocket" },
    });
    const rejected = validateLiveUpgrade(req);
    expect(rejected).toBeInstanceOf(Response);
    expect(rejected?.status).toBe(403);
  });

  it("accepts same-origin WebSocket upgrade shape", () => {
    const req = new Request("http://localhost:8080/api/live", {
      method: "GET",
      headers: { origin: "http://localhost:8080", upgrade: "websocket" },
    });
    expect(validateLiveUpgrade(req)).toBeNull();
  });

  it("rejects unauthenticated or malformed live upgrade tokens with 401", async () => {
    const req = new Request("http://localhost:8080/api/live", {
      method: "GET",
      headers: { origin: "http://localhost:8080", upgrade: "websocket" },
    });
    const res = await authenticateLiveUpgrade(req);
    expect(res).toBeInstanceOf(Response);
    if (res instanceof Response) expect(res.status).toBe(401);

    const badReq = new Request("http://localhost:8080/api/live", {
      method: "GET",
      headers: {
        origin: "http://localhost:8080",
        upgrade: "websocket",
        "sec-websocket-protocol": "lexia.live.v1, bearer.not-a-jwt",
      },
    });
    const badRes = await authenticateLiveUpgrade(badReq);
    expect(badRes).toBeInstanceOf(Response);
    if (badRes instanceof Response) expect(badRes.status).toBe(401);
  });
});

describe("CSJ detail token binding", () => {
  it("validates only the exact server-issued code and rejects forged or mismatched codes", async () => {
    const token = await signCsjDetailCode(123456);
    expect(await verifyCsjDetailToken(123456, token)).toBe(true);
    expect(await verifyCsjDetailToken(999999, token)).toBe(false);
    expect(await verifyCsjDetailToken(123456, "1999999999." + "0".repeat(64))).toBe(false);
  });
});