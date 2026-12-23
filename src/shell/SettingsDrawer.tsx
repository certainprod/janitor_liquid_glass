import React from 'react';
import { GlassTabs } from '@/components/liquid-glass';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverDescription,
  GlassPopoverTitle,
  GlassPopoverTrigger,
} from '@/components/liquid-glass/glass-popover';
import type { ChatBackdrop, DockPosition, ExtensionSettings, GlassMaterial, RenderMode } from '@/storage/settings';
import { SlidersIcon } from './Icons';

interface SettingsPopoverProps {
  settings: ExtensionSettings;
  onUpdate: (patch: Partial<Omit<ExtensionSettings, 'schemaVersion'>>) => void;
}

export function SettingsPopover({ settings, onUpdate }: SettingsPopoverProps) {
  return (
    <GlassPopover
      key={settings.dockPosition}
      from={settings.dockPosition === 'top' ? 'top' : 'bottom'}
    >
      <GlassPopoverTrigger
        aria-label="Liquid Glass settings"
        className="h-10 w-10 !px-0"
      >
        <SlidersIcon />
      </GlassPopoverTrigger>
      {/* `over="edge"` is required: with the default `over="center"` liquid-glass forces side="bottom". */}
      <GlassPopoverContent
        over="edge"
        side={settings.dockPosition === 'top' ? 'bottom' : 'top'}
        align="start"
        sideOffset={12}
        className="w-80"
        style={
          {
            '--glass-tint':
              settings.material === 'tinted'
                ? 'rgba(14, 16, 22, 0.86)'
                : 'rgba(26, 28, 36, 0.52)',
          } as React.CSSProperties
        }
      >
        <GlassPopoverTitle>Liquid Glass</GlassPopoverTitle>
        <GlassPopoverDescription>
          Real-DOM refraction over the JanitorAI chat view.
        </GlassPopoverDescription>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">Material</span>
            <GlassTabs
              aria-label="Glass material"
              size="sm"
              value={settings.material}
              onValueChange={(value) => onUpdate({ material: value as GlassMaterial })}
              options={[
                { value: 'clear', label: 'Clear' },
                { value: 'tinted', label: 'Tinted' },
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">Mode</span>
            <GlassTabs
              aria-label="Render mode"
              size="sm"
              value={settings.renderMode}
              onValueChange={(value) => onUpdate({ renderMode: value as RenderMode })}
              options={[
                { value: 'webgl', label: 'WebGL2' },
                { value: 'lite', label: 'Lite' },
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">Dock</span>
            <GlassTabs
              aria-label="Dock position"
              size="sm"
              value={settings.dockPosition}
              onValueChange={(value) => onUpdate({ dockPosition: value as DockPosition })}
              options={[
                { value: 'bottom', label: 'Bottom' },
                { value: 'top', label: 'Top' },
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Backdrop</span>
            <GlassTabs
              aria-label="Chat backdrop"
              size="sm"
              value={settings.chatBackdrop}
              onValueChange={(value) => onUpdate({ chatBackdrop: value as ChatBackdrop })}
              options={[
                { value: 'art', label: 'Art' },
                { value: 'grid', label: 'Grid' },
                { value: 'dots', label: 'Dots' },
                { value: 'plain', label: 'Plain' },
              ]}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-sm font-medium">Bubble glass</span>
            <Switch
              label=""
              size="sm"
              checked={settings.chatBubbleGlass}
              onChange={(checked) => onUpdate({ chatBubbleGlass: checked })}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <GlassPopoverClose
            onClick={() => onUpdate({ enabled: false })}
          >
            Disable
          </GlassPopoverClose>
          <GlassPopoverClose variant="solid">
            Done
          </GlassPopoverClose>
        </div>
      </GlassPopoverContent>
    </GlassPopover>
  );
}
