import { describe, expect, it } from "vitest";
import { allowed, deviceFacts, errorType, errorWhere } from "../src/games/core/telemetry";

describe("game telemetry", () => {
  const nav = {} as Partial<Navigator>;

  it("reports only from the live site", () => {
    expect(allowed("tranmani.com", nav, "", false)).toBe(true);
    expect(allowed("www.tranmani.com", nav, "", false)).toBe(true);
    expect(allowed("localhost", nav, "", false)).toBe(false);
    expect(allowed("portfolio-calm.vercel.app", nav, "", false)).toBe(false);
  });

  it("stays quiet for test browsers and privacy signals", () => {
    expect(allowed("tranmani.com", { webdriver: true }, "", false)).toBe(false);
    expect(allowed("tranmani.com", { globalPrivacyControl: true } as Partial<Navigator>, "", false)).toBe(false);
    expect(allowed("tranmani.com", { doNotTrack: "1" }, "", false)).toBe(false);
  });

  it("honours the owner's opt-out and its undo", () => {
    expect(allowed("tranmani.com", nav, "?beacon=off", false)).toBe(false);
    expect(allowed("tranmani.com", nav, "", true)).toBe(false);
    expect(allowed("tranmani.com", nav, "?x=1&beacon=on", true)).toBe(true);
    // Only the exact values count: ?beacon=on-call is not an undo.
    expect(allowed("tranmani.com", nav, "?beacon=on-call", true)).toBe(false);
    expect(allowed("tranmani.com", nav, "?beacon=offline", false)).toBe(true);
  });

  it("reads only coarse device facts", () => {
    const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15";
    expect(deviceFacts(iphone, true, 390)).toEqual({ os: "ios", model: "phone" });
    const ipadDesktopUa = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15";
    expect(deviceFacts(ipadDesktopUa, true, 820)).toEqual({ os: "ios", model: "tablet" });
    expect(deviceFacts(ipadDesktopUa, false, 1080)).toEqual({ os: "macos", model: "desktop" });
    expect(deviceFacts("Mozilla/5.0 (Linux; Android 14; GM1913)", true, 412)).toEqual({ os: "android", model: "phone" });
    expect(deviceFacts("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", false, 1080)).toEqual({ os: "windows", model: "desktop" });
  });

  it("sends the kind of error and its file, never the message", () => {
    expect(errorType(new TypeError("token=secret"))).toBe("TypeError");
    expect(errorType({ name: "me@example.com" })).toBe("other");
    expect(errorType("a string reason")).toBe("other");
    expect(errorType(undefined)).toBe("other");
    const o = "https://tranmani.com";
    expect(errorWhere(`${o}/_astro/main.Ab1_c.js?v=1#x`, 12, 4, o)).toBe("main.Ab1_c.js:12:4");
    expect(errorWhere("https://other.example/x.js", 1, 1, o)).toBe("external");
    expect(errorWhere(`${o}/games/merge-isle/`, 3, 0, o)).toBe("page");
    expect(errorWhere("", 0, 0, o)).toBe("external");
  });

});
