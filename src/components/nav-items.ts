import { site } from "@/config/site";

/** Only sections that exist get a menu item, so there are no dead links. */
export function mainNav() {
  return [
    { href: "/", label: "Overview", match: (p: string) => p === "/" },
    ...(site.features.library ? [{ href: "/library/itct", label: "Library", match: (p: string) => p.startsWith("/library") }] : []),
    ...(site.features.vivaPractice ? [{ href: "/viva", label: "Viva practice", match: (p: string) => p.startsWith("/viva") }] : []),
  ];
}
