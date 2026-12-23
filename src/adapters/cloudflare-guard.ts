const CHALLENGE_TITLE_PATTERN = /just a moment|attention required|checking your browser/i;

export function isCloudflareChallenge(doc: Document = document): boolean {
  if (doc.querySelector('#challenge-running, #cf-wrapper, #cf-challenge-running, .cf-browser-verification')) {
    return true;
  }
  if (doc.querySelector('iframe[src*="challenges.cloudflare.com"]')) {
    return true;
  }
  if (CHALLENGE_TITLE_PATTERN.test(doc.title ?? '')) {
    return true;
  }
  return false;
}
