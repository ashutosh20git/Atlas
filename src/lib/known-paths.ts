import { libraryCourses } from "@content/library";
import { experimentPages } from "@content/pages";

const experiments = new Set<string>(experimentPages);
// A subject has pages only if at least one experiment does (same rule as visibleSubjects).
const subjects = new Set(experimentPages.map((p) => p.split("/")[0]));
// Every Semester 6 theory course has a library page, with or without lab pages.
const library = new Set(libraryCourses.map((c) => c.slug));

/**
 * True for /labs/<subject>, /labs/<subject>/<slug> and /library/<course> URLs whose slug does
 * not exist. The proxy answers those with a 404 before the page starts streaming (with Cache
 * Components a page's own notFound() can only send the not-found UI with a 200).
 * Every other path is left to Next.js.
 */
export function isUnknownContentPath(pathname: string): boolean {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "labs" && parts.length === 2) return !subjects.has(parts[1]);
  if (parts[0] === "labs" && parts.length === 3) return !experiments.has(`${parts[1]}/${parts[2]}`);
  if (parts[0] === "library" && parts.length === 2) return !library.has(parts[1]);
  return false;
}
