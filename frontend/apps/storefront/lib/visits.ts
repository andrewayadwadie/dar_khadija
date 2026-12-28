import { pagePattern } from "./page-pattern";

/** The steps of a sale that the shop counts. None of them says what was added, typed or paid. */
type VisitEvent = "add_to_bag" | "begin_checkout" | "order_placed" | "coupon_applied" | "search";

/** Where she came from belongs to her first page only. */
let hasArrived = false;

/** The other site without its page, because that may hold what she searched for there. */
function otherSite() {
  if (hasArrived) return;
  hasArrived = true;
  const { hostname } = new URL(document.referrer || location.href);
  return hostname && hostname !== location.hostname ? `https://${hostname}` : undefined;
}

/**
 * Tells the counter on our own server, without a cookie and without waiting (016 FR-005). A shop without one, a blocked
 * address or a server that is down changes nothing for her.
 */
function send(path: string, name?: VisitEvent) {
  try {
    // Set by Document. Without it nothing is counted.
    const website = document.documentElement.dataset.visits;
    if (!website) return;
    const payload = {
      website,
      hostname: location.hostname,
      language: navigator.language,
      screen: `${screen.width}x${screen.height}`,
      url: pagePattern(path),
      referrer: name ? undefined : otherSite(),
      name,
    };
    const body = JSON.stringify({ type: "event", payload });
    navigator.sendBeacon("/visits", new Blob([body], { type: "application/json" }));
  } catch {
    // Not worth a word to her.
  }
}

export const countView = (path: string) => send(path);
export const countEvent = (name: VisitEvent) => send(location.pathname, name);
