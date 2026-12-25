import React, { useEffect, useState } from 'react';
import type { JanitorRoute } from '@/adapters/route-observer';
import type { ExtensionSettings } from '@/storage/settings';
import { SettingsPopover } from './SettingsDrawer';

interface ChatFloatingDockProps {
  settings: ExtensionSettings;
  route: JanitorRoute;
  pathname?: string;
  onUpdate: (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => void;
}

/**
 * Compact floating settings trigger anchored in a free edge margin so it never
 * clips off-screen or overlaps JanitorAI's composer / Thinking / Send controls.
 * Respects iOS safe-area insets and hides while the mobile virtual keyboard is open.
 */
export function ChatFloatingDock({
  settings,
  route,
  pathname,
  onUpdate,
}: ChatFloatingDockProps) {
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [chatDockPos, setChatDockPos] = useState<{ top: number; left?: number } | null>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const check = () => {
      // On iOS Safari / mobile, visualViewport.height shrinks significantly when the keyboard opens.
      setKeyboardOpen(window.innerHeight - vv.height > 140);
    };
    check();
    vv.addEventListener('resize', check, { passive: true });
    return () => vv.removeEventListener('resize', check);
  }, []);

  const isTop = settings.dockPosition === 'top';

  useEffect(() => {
    const html = document.documentElement;
    if (route === 'chat' && isTop) {
      html.setAttribute('data-lg-has-dock', 'top');
    } else {
      html.removeAttribute('data-lg-has-dock');
    }
    return () => {
      html.removeAttribute('data-lg-has-dock');
    };
  }, [route, isTop]);

  useEffect(() => {
    if (route !== 'chat' || !isTop) {
      setChatDockPos(null);
      return;
    }

    let rafId = 0;
    let observer: ResizeObserver | null = null;
    let observedHeader: Element | null = null;

    const measure = () => {
      const header = document.querySelector<HTMLElement>('[class*="_headerContainer_"]');
      if (!header) {
        setChatDockPos(null);
        return;
      }
      if (observer && observedHeader !== header) {
        if (observedHeader) observer.unobserve(observedHeader);
        observer.observe(header);
        observedHeader = header;
      }
      const rect = header.getBoundingClientRect();
      if (rect.height <= 0) return;
      if (window.innerWidth <= 640) {
        const backBtn = header.querySelector<HTMLElement>(
          'button[class*="_desktopBackBtn_"], button',
        );
        const btnSize = 34;
        const top = Math.round(rect.top + (rect.height - btnSize) / 2);
        const left = backBtn
          ? Math.round(backBtn.getBoundingClientRect().right + 6)
          : Math.round(rect.left + 48);
        setChatDockPos({ top, left });
      } else {
        setChatDockPos({ top: Math.ceil(rect.bottom + 8) });
      }
    };

    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(measure);
      });
    }

    measure();
    const timer = window.setTimeout(measure, 350);
    const lateTimer = window.setTimeout(measure, 1100);
    window.addEventListener('resize', measure, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
      window.clearTimeout(lateTimer);
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [route, pathname, isTop]);

  if (keyboardOpen) return null;

  const dockStyle =
    route === 'chat' && isTop && chatDockPos !== null
      ? ({
          '--lg-dock-top': `${chatDockPos.top}px`,
          ...(chatDockPos.left !== undefined
            ? { '--lg-dock-left': `${chatDockPos.left}px` }
            : {}),
        } as React.CSSProperties)
      : undefined;

  return (
    <div
      data-lg-interactive=""
      data-position={isTop ? 'top' : 'bottom'}
      style={dockStyle}
      className="lg-floating-dock fixed z-[9995]"
    >
      <SettingsPopover settings={settings} route={route} onUpdate={onUpdate} />
    </div>
  );
}
