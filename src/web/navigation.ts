import supportMap from "../../electron/support-map.json";
import { slugComboText } from "../combo-slug";

export type WebRoute =
  | { page: "history" }
  | {
      page: "characters";
      characterId?: string;
      supportId?: string;
      section?: string | null;
    };

export const characterRoutePaths = new Set([
  "characters",
  ...Object.entries(supportMap).flatMap(([character, supports]) => {
    const path = `characters/${slugComboText(character)}`;
    return [path, ...Object.values(supports).map((support) => `${path}/${slugComboText(support)}`)];
  }),
]);

export function readWebRoute(
  { pathname, search }: Pick<Location, "pathname" | "search">,
  base: string,
): WebRoute {
  const path = pathname.slice(base.length).replace(/\/(?:index\.html)?$/, "");
  if (!pathname.startsWith(base) || !characterRoutePaths.has(path)) return { page: "history" };

  const [, characterId, supportId] = path.split("/");
  return {
    page: "characters",
    characterId,
    supportId,
    section: new URLSearchParams(search).get("tab"),
  };
}

export function webRouteHref(route: WebRoute, base: string): string {
  if (route.page === "history") return base;

  let path = "characters";
  const characterPath = `${path}/${route.characterId}`;
  if (characterRoutePaths.has(characterPath)) {
    path = characterPath;
    const supportPath = `${path}/${route.supportId}`;
    if (characterRoutePaths.has(supportPath)) path = supportPath;
  }
  const tab =
    route.section && route.section !== "combos"
      ? new URLSearchParams({ tab: route.section })
      : null;
  return `${base}${path}/${tab ? `?${tab}` : ""}`;
}
