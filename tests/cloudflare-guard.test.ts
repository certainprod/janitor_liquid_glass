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

  it('detects challenge iframe', () => {
    document.body.innerHTML = '<iframe src="https://challenges.cloudflare.com/cdn-cgi/challenge-platform"></iframe>';
    expect(isCloudflareChallenge(document)).toBe(true);
  });

  it('detects challenge document title', () => {
    document.title = 'Just a moment...';
    expect(isCloudflareChallenge(document)).toBe(true);
  });
});
