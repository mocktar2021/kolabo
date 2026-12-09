/* The App Store badge: the address it sends people to, and the two files it
   shows.

   The address is checked because it is the one thing in this change a typo
   would break silently: a wrong id still renders a perfectly good badge, and
   the visitor finds out on Apple's "not available" page. The files are checked
   because the component builds their path from the language, so a missing one
   is a broken image on half the site and nothing else would say so. */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { APP_STORE_ID, APP_STORE_URL, GOOGLE_PLAY_ID, GOOGLE_PLAY_URL } from "./appStoreStrings";

const HERE = dirname(fileURLToPath(import.meta.url));
const BADGES = resolve(HERE, "..", "..", "public", "badges");

describe("App Store badge", () => {
  it("links to the Kolabo Africa listing, with no storefront in the path", () => {
    const url = new URL(APP_STORE_URL);
    expect(url.protocol).toBe("https:");
    expect(url.hostname).toBe("apps.apple.com");
    expect(url.pathname).toBe(`/app/kolabo-africa/id${APP_STORE_ID}`);
  });

  it("links to the Kolabo Africa Google Play listing", () => {
    const url = new URL(GOOGLE_PLAY_URL);
    expect(url.protocol).toBe("https:");
    expect(url.hostname).toBe("play.google.com");
    expect(url.pathname).toBe("/store/apps/details");
    expect(url.searchParams.get("id")).toBe(GOOGLE_PLAY_ID);
  });

  it.each(["en", "fr"])("ships the %s Google Play badge as a PNG", (lang) => {
    const file = resolve(BADGES, `google-play-${lang}.png`);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file).subarray(1, 4).toString("ascii")).toBe("PNG");
  });

  it.each(["en", "fr"])("ships the %s badge as an SVG", (lang) => {
    const file = resolve(BADGES, `app-store-${lang}.svg`);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, "utf8")).toContain("<svg");
  });
});
