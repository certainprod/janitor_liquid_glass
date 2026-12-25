const CHALLENGE_TITLE_PATTERN = /just a moment|attention required|checking your browser/i;

/**
 * Returns true only for full-page Cloudflare interstitial challenges.
 * Embedded Turnstile iframes inside normal pages (e.g. `/login`) are NOT
 * full-page challenges, so we keep the site skin active without ever touching
 * or obscuring the Turnstile iframe itself.
 */
export function isCloudflareChallenge(doc: Document = document): boolean {
  if (doc.querySelector('#challenge-running, #cf-wrapper, #cf-challenge-running, .cf-browser-verification')) {
    return true;
  }
  if (CHALLENGE_TITLE_PATTERN.test(doc.title ?? '')) {
    return true;
  }
  return false;
}
