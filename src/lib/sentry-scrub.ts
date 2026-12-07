import type { ErrorEvent } from "@sentry/nextjs";

/**
 * Drizzle puts every bound value of a failed query in the error message
 * ("Failed query: ...\nparams: ..."): message text, file names, usernames,
 * even password hashes. Keep the query, drop the values, before anything
 * leaves for Sentry. Breadcrumbs get the same treatment, since console.error
 * of such an error becomes a breadcrumb.
 */
const PARAMS = /(\n|\\n)params:[\s\S]*$/;

export function scrubText(s: string): string;
export function scrubText(s: string | undefined): string | undefined;
export function scrubText(s: string | undefined) {
  return s?.replace(PARAMS, "$1params: [disaring]");
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.message) event.message = scrubText(event.message);
  for (const ex of event.exception?.values ?? []) ex.value = scrubText(ex.value);
  for (const crumb of event.breadcrumbs ?? []) {
    crumb.message = scrubText(crumb.message);
    if (Array.isArray(crumb.data?.arguments)) {
      crumb.data.arguments = crumb.data.arguments.map((a: unknown) => (typeof a === "string" ? scrubText(a) : "[disaring]"));
    }
  }
  return event;
}
