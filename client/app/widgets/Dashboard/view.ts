import { LAST_WEEK } from "~/models/dashboard";

/* What the dashboard is showing, kept in its URL: the shop ?chair= names and the week
   ?week= pages to. Links that open or close something over the dashboard carry both,
   so it stays where it was. */

/** The week ?week= names, from 0 to LAST_WEEK. Anything else is this week, 0. */
export function pageOf(params: URLSearchParams): number {
  const raw = params.get("week") ?? "";
  const week = /^\d{1,2}$/.test(raw) ? Number(raw) : 0;
  return week <= LAST_WEEK ? week : 0;
}

/** `chair=…&week=…` for this shop and week, leaving out a missing shop and week 0. */
export function view(chair: string | null, page: number): string {
  const kept = new URLSearchParams();
  if (chair) kept.set("chair", chair);
  if (page > 0) kept.set("week", String(page));
  return kept.toString();
}

/** The shop and week the dashboard's URL shows, as view() writes them. */
export function keepView(params: URLSearchParams): string {
  return view(params.get("chair"), pageOf(params));
}
