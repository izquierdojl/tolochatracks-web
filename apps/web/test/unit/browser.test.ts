import { describe, expect, it } from "vitest";
import { shortBrowser } from "../../src/activity/browser.ts";

describe("Nombres cortos de navegador", () => {
  it.each([
    [
      "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
      "Firefox en Linux",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36",
      "Chrome en Windows",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0",
      "Edge en Windows",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15",
      "Safari en macOS",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
      "Safari en iOS",
    ],
    [
      "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36",
      "Chrome en Android",
    ],
    ["TolochaTracks/0.14.0", "TolochaTracks"],
    [undefined, "Navegador desconocido"],
    ["", "Navegador desconocido"],
    ["un programa raro", "Navegador desconocido"],
  ])("Navegador %s -> %s", (ua, expected) => {
    expect(shortBrowser(ua)).toBe(expected);
  });
});
