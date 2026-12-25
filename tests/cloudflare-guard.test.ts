import { describe, expect, it, beforeEach } from 'vitest';
import { isCloudflareChallenge } from '@/adapters/cloudflare-guard';

describe('isCloudflareChallenge', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.title = 'JanitorAI';
  });

  it('returns false on normal page', () => {
    document.body.innerHTML = '<main><div>Chat</div></main>';
    expect(isCloudflareChallenge(document)).toBe(false);
  });

  it('detects challenge wrapper element', () => {
    document.body.innerHTML = '<div id="cf-wrapper"></div>';
    expect(isCloudflareChallenge(document)).toBe(true);
  });

  it('does not block normal pages with an embedded Turnstile iframe (e.g. /login)', () => {
    document.body.innerHTML = '<form><iframe src="https://challenges.cloudflare.com/cdn-cgi/challenge-platform"></iframe></form>';
    expect(isCloudflareChallenge(document)).toBe(false);
  });

  it('detects challenge document title', () => {
    document.title = 'Just a moment...';
    expect(isCloudflareChallenge(document)).toBe(true);
  });
});
