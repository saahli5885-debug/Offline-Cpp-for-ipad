import type { EffectiveLayout, LayoutPreference } from '../types/compiler';

export type WordWrapPreference = 'auto' | 'on' | 'off';

export const MIN_SPLIT_RATIO = 0.28;
export const MAX_SPLIT_RATIO = 0.74;

/**
 * Resolves the optimal workspace layout for Full HD monitors, desktops,
 * 11-inch iPad Air M2 landscape (1180x820), iPad 50/50 Split View (~585x820),
 * iPad portrait (820x1180), and narrow Slide Over / mobile (<520px).
 */
export function resolveEffectiveLayout(
  preference: LayoutPreference,
  viewportWidth: number,
  viewportHeight: number
): EffectiveLayout {
  if (preference !== 'auto') {
    if (preference === 'side-by-side' && viewportWidth < 480) {
      return 'tabs';
    }
    return preference;
  }

  // Wide screens (Full HD 1920x1080, Desktop 1440x900, iPad Air 11" full landscape 1180x820)
  if (viewportWidth >= 860) {
    return 'side-by-side';
  }

  // Medium widths (iPad Air 11" 50/50 Split View ~585x820, 2/3 Split View ~663x820, Portrait 820x1180)
  if (viewportWidth >= 520 && viewportHeight >= 520) {
    return 'stacked';
  }

  // Narrow iPad 1/3 Split View / Slide Over / mobile
  return 'tabs';
}

/**
 * Automatically enables line wrapping when the screen shrinks to half-screen
 * (<= 980px, covering half of Full HD and iPad Split View) or when the editor
 * pane itself is narrowed (<= 680px, e.g. dragging the divider left on iPad/desktop).
 */
export function resolveWordWrap(
  preference: WordWrapPreference,
  viewportWidth: number,
  editorWidth?: number
): boolean {
  if (preference === 'on') return true;
  if (preference === 'off') return false;
  if (viewportWidth <= 980) return true;
  if (editorWidth !== undefined && editorWidth > 0 && editorWidth <= 680) return true;
  return false;
}

export function clampSplitRatio(ratio: number): number {
  if (!Number.isFinite(ratio)) return 0.56;
  return Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio));
}

export function getDefaultSplitRatio(viewportWidth: number): number {
  if (viewportWidth >= 1600) return 0.58; // Full HD 1920x1080
  if (viewportWidth >= 1100) return 0.56; // Desktop 1440 & iPad Air 11" full screen
  return 0.54;
}

export const MIN_TOP_EDGE_OFFSET = 0;
export const MAX_TOP_EDGE_OFFSET = 64;

export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 24;
export const DEFAULT_FONT_SIZE = 14;

export function clampFontSize(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FONT_SIZE;
  return Math.round(Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, value)));
}

export function parseFontSizeInput(raw: string, fallback = DEFAULT_FONT_SIZE): number {
  const trimmed = raw.trim();
  if (!trimmed) return clampFontSize(fallback);
  if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(trimmed)) {
    return clampFontSize(fallback);
  }
  const parsed = Number.parseFloat(trimmed.replace(',', '.'));
  if (!Number.isFinite(parsed)) return clampFontSize(fallback);
  return clampFontSize(parsed);
}

export function clampTopEdgeOffset(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(MAX_TOP_EDGE_OFFSET, Math.max(MIN_TOP_EDGE_OFFSET, value)));
}

export function parseTopEdgeOffset(raw: string): number {
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  return clampTopEdgeOffset(parsed);
}

export interface PortalDropdownRect {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

/**
 * Computes fixed viewport coordinates for a portal dropdown anchored below a trigger,
 * clamped within viewport bounds with padding so it never clips off-screen on iPad Split View.
 */
export function computePortalDropdownPosition(
  triggerRect: { left: number; right: number; bottom: number },
  preferredWidth: number,
  viewportWidth: number,
  viewportHeight: number,
  padding = 8
): PortalDropdownRect {
  const maxAvailableWidth = Math.max(180, viewportWidth - padding * 2);
  const width = Math.min(preferredWidth, maxAvailableWidth);
  const maxLeft = Math.max(padding, viewportWidth - width - padding);
  const left = Math.min(Math.max(padding, triggerRect.left), maxLeft);
  const rawTop = triggerRect.bottom + 4;
  const maxTop = Math.max(padding, viewportHeight - 148 - padding);
  const top = Math.min(Math.max(padding, rawTop), maxTop);
  const maxHeight = Math.max(140, Math.min(320, viewportHeight - top - padding));

  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(width),
    maxHeight: Math.round(maxHeight),
  };
}

export const MIN_CONSOLE_COLLAPSED_HEIGHT = 120;
export const DEFAULT_CONSOLE_COLLAPSED_HEIGHT = 135;
export const MAX_CONSOLE_EXPANDED_RATIO = 0.72;
export const EMPTY_CONSOLE_EXPANDED_RATIO = 0.4;
export const CONSOLE_AUTOFIT_BREATHING_PADDING = 16;

export interface AutoFitConsoleHeightParams {
  workspaceHeight: number;
  contentHeight: number;
  headerHeight: number;
  footerHeight: number;
  warningsHeight?: number;
  hasContent: boolean;
  minCollapsedHeight?: number;
  maxRatio?: number;
}

/**
 * Computes the exact expanded pixel height for the Console panel in stacked layout:
 * - When content is present: header + warnings + content scrollHeight + footer + 16px breathing padding,
 *   clamped to [minCollapsedHeight, workspaceHeight * 0.72].
 * - When console is empty (e.g. focused via shortcut before running): ~40% of workspace height.
 */
export function computeAutoFitConsoleHeight(params: AutoFitConsoleHeightParams): number {
  const minH = Math.max(88, Math.round(params.minCollapsedHeight ?? MIN_CONSOLE_COLLAPSED_HEIGHT));
  const workspaceH = Number.isFinite(params.workspaceHeight) && params.workspaceHeight > 0
    ? params.workspaceHeight
    : 600;
  const maxRatio = params.maxRatio ?? MAX_CONSOLE_EXPANDED_RATIO;
  const maxH = Math.max(minH, Math.floor(workspaceH * maxRatio));

  if (!params.hasContent) {
    const emptyTarget = Math.round(workspaceH * EMPTY_CONSOLE_EXPANDED_RATIO);
    return Math.min(maxH, Math.max(minH, emptyTarget));
  }

  const ideal = Math.ceil(
    Math.max(0, params.headerHeight) +
      Math.max(0, params.warningsHeight ?? 0) +
      Math.max(0, params.contentHeight) +
      Math.max(0, params.footerHeight) +
      CONSOLE_AUTOFIT_BREATHING_PADDING
  );

  return Math.min(maxH, Math.max(minH, ideal));
}

export function clampConsoleHeight(
  heightPx: number,
  workspaceHeight: number,
  minHeight = MIN_CONSOLE_COLLAPSED_HEIGHT,
  maxRatio = 0.78
): number {
  if (!Number.isFinite(heightPx)) return DEFAULT_CONSOLE_COLLAPSED_HEIGHT;
  const maxH = Math.max(minHeight, Math.floor((workspaceHeight > 0 ? workspaceHeight : 600) * maxRatio));
  return Math.round(Math.min(maxH, Math.max(minHeight, heightPx)));
}

