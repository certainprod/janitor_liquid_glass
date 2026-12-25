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
const SITE_BACKDROP_STYLE: Record<SiteBackdrop, React.CSSProperties> = {
  tahoe: {
    backgroundColor: '#040812',
  },
  dark_stock: {
    backgroundColor: '#0b0c10',
  },
  ti_black: {
    backgroundColor: '#08090d',
    backgroundImage:
      'radial-gradient(110% 75% at 50% 0%, rgba(120, 130, 152, 0.09) 0%, rgba(8, 9, 13, 0) 68%)',
  },
  ti_blue: {
    backgroundColor: '#070e1d',
    backgroundImage:
      'radial-gradient(100% 75% at 50% 0%, rgba(44, 112, 206, 0.18) 0%, rgba(7, 14, 29, 0) 70%)',
  },
  bb_gray: {
    backgroundColor: '#14161d',
    backgroundImage:
      'radial-gradient(105% 70% at 50% 0%, rgba(154, 164, 184, 0.12) 0%, rgba(20, 22, 29, 0) 68%)',
  },
};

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

  const showTahoeCanvas = route === 'chat' ? chatBackdrop === 'tahoe' : backdrop === 'tahoe';
  const surfaceStyle = showTahoeCanvas ? SITE_BACKDROP_STYLE.tahoe : SITE_BACKDROP_STYLE[backdrop];

  return createPortal(
    <div
      data-lg-site-backdrop-layer=""
      data-lg-backdrop-kind={showTahoeCanvas ? 'tahoe' : backdrop}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: -1,
        pointerEvents: 'none',
        overflow: 'hidden',
        ...surfaceStyle,
      }}
    >
      {showTahoeCanvas && <TahoeSilkCanvas />}
    </div>,
    document.body,
  );
}
