import { describe, expect, it } from "vite-plus/test";
import { characterRoutePaths, readWebRoute, webRouteHref } from "./navigation";

const base = "/labatar/";

describe("web navigation", () => {
  it("opens a shared pairing with or without a trailing slash", () => {
    for (const pathname of [
      "/labatar/characters/aang/gyatso",
      "/labatar/characters/aang/gyatso/",
    ]) {
      expect(readWebRoute({ pathname, search: "?tab=tech" }, base)).toEqual({
        page: "characters",
        characterId: "aang",
        supportId: "gyatso",
        section: "tech",
      });
    }
  });

  it("round-trips every character URL emitted for GitHub Pages", () => {
    for (const path of characterRoutePaths) {
      const pathname = `${base}${path}/`;
      const route = readWebRoute({ pathname, search: "" }, base);
      expect(route.page).toBe("characters");
      expect(webRouteHref(route, base)).toBe(pathname);
    }
  });

  it("generates public URLs for navigation and falls back from unknown supports", () => {
    expect(webRouteHref({ page: "history" }, base)).toBe(base);
    expect(
      webRouteHref(
        {
          page: "characters",
          characterId: "avatar-aang",
          supportId: "guru-pathik",
          section: "oki",
        },
        base,
      ),
    ).toBe("/labatar/characters/avatar-aang/guru-pathik/?tab=oki");
    expect(
      webRouteHref(
        { page: "characters", characterId: "aang", supportId: "naga", section: "combos" },
        base,
      ),
    ).toBe("/labatar/characters/aang/");
  });
});
