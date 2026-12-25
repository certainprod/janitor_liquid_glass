import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { JanitorRoute } from '@/adapters/route-observer';
import type { ChatBackdrop, SiteBackdrop } from '@/storage/settings';
import { TahoeSilkCanvas } from './TahoeSilkCanvas';

interface SiteBackdropLayerProps {
  backdrop: SiteBackdrop;
  chatBackdrop?: ChatBackdrop;
  route: JanitorRoute;
}

function hasCustomProfileBackground(): boolean {
  const isRealBgImage = (raw: string | null | undefined): boolean => {
    if (!raw) return false;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'none') return false;
    if (/^url\(\s*["']?\s*["']?\s*\)$/i.test(trimmed)) return false;
    return true;
  };
  if (isRealBgImage(getComputedStyle(document.body).backgroundImage)) return true;
  const pageBg = document.querySelector<HTMLElement>('.pp-page-background');
  if (pageBg && isRealBgImage(getComputedStyle(pageBg).backgroundImage)) return true;
  return false;
}

/**
 * Renders the macOS Tahoe live silk canvas backdrop behind JanitorAI content.
 * On `chat`, renders only when `chatBackdrop === 'tahoe'`.
 * On `profile`, preserves creator custom backgrounds and falls back to Tahoe
 * when the profile has no custom background.
 */
export function SiteBackdropLayer({ backdrop, chatBackdrop, route }: SiteBackdropLayerProps) {
  const [profileUsesFallback, setProfileUsesFallback] = useState(false);

  useEffect(() => {
    if (route !== 'profile') {
      setProfileUsesFallback(false);
      return;
    }
    const html = document.documentElement;
    const check = () => {
      const custom = hasCustomProfileBackground();
      if (custom) {
        setProfileUsesFallback(false);
        html.removeAttribute('data-lg-site-backdrop');
      } else {
        setProfileUsesFallback(true);
        html.setAttribute('data-lg-site-backdrop', backdrop);
      }
    };
    check();
    const timer = window.setTimeout(check, 450);
    return () => {
      window.clearTimeout(timer);
      if (html.getAttribute('data-lg-route') === 'profile') {
        html.removeAttribute('data-lg-site-backdrop');
      }
    };
  }, [route, backdrop]);

  if (route === 'profile' && !profileUsesFallback) return null;
  if (route === 'chat' && chatBackdrop !== 'tahoe') return null;

  return createPortal(
    <div
      data-lg-site-backdrop-layer=""
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: -1,
        pointerEvents: 'none',
        overflow: 'hidden',
        backgroundColor: '#040812',
      }}
    >
      <TahoeSilkCanvas />
    </div>,
    document.body,
  );
}
