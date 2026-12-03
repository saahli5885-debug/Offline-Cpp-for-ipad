import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFontSize,
  clampSplitRatio,
  clampTopEdgeOffset,
  computePortalDropdownPosition,
  getDefaultSplitRatio,
  parseFontSizeInput,
  parseTopEdgeOffset,
  resolveEffectiveLayout,
  resolveWordWrap,
} from './layout';

test('resolves side-by-side on Full HD, desktop, and iPad Air 11-inch landscape', () => {
  assert.equal(resolveEffectiveLayout('auto', 1920, 1080), 'side-by-side');
  assert.equal(resolveEffectiveLayout('auto', 1440, 900), 'side-by-side');
  assert.equal(resolveEffectiveLayout('auto', 1180, 820), 'side-by-side');
});

test('resolves stacked split on iPad Air 11-inch 50/50 Split View and iPad portrait', () => {
  assert.equal(resolveEffectiveLayout('auto', 585, 820), 'stacked');
  assert.equal(resolveEffectiveLayout('auto', 585, 640), 'stacked');
  assert.equal(resolveEffectiveLayout('auto', 820, 1180), 'stacked');
});

test('resolves tabs on narrow iPad Slide Over and mobile viewports', () => {
  assert.equal(resolveEffectiveLayout('auto', 390, 844), 'tabs');
  assert.equal(resolveEffectiveLayout('auto', 460, 820), 'tabs');
});

test('respects all 3 explicit layout modes including tabs on wide screens', () => {
  assert.equal(resolveEffectiveLayout('stacked', 1920, 1080), 'stacked');
  assert.equal(resolveEffectiveLayout('tabs', 1920, 1080), 'tabs');
  assert.equal(resolveEffectiveLayout('tabs', 585, 820), 'tabs');
  assert.equal(resolveEffectiveLayout('side-by-side', 585, 820), 'side-by-side');
  assert.equal(resolveEffectiveLayout('side-by-side', 390, 844), 'tabs');
});

test('enables word wrap automatically at half-screen / iPad Split View and respects overrides', () => {
  assert.equal(resolveWordWrap('auto', 1920, 1100), false);
  assert.equal(resolveWordWrap('auto', 1440, 800), false);
  assert.equal(resolveWordWrap('auto', 960, 960), true); // Half of Full HD
  assert.equal(resolveWordWrap('auto', 585, 330), true); // iPad 50/50 Split View
  assert.equal(resolveWordWrap('auto', 1180, 500), true); // Narrow side-by-side editor pane
  assert.equal(resolveWordWrap('on', 1920, 1100), true);
  assert.equal(resolveWordWrap('off', 585, 330), false);
});

test('clamps split ratio within safe bounds and adapts defaults', () => {
  assert.equal(clampSplitRatio(0.1), 0.28);
  assert.equal(clampSplitRatio(0.95), 0.74);
  assert.equal(clampSplitRatio(0.5), 0.5);
  assert.equal(clampSplitRatio(Number.NaN), 0.56);
  assert.equal(getDefaultSplitRatio(1920), 0.58);
  assert.equal(getDefaultSplitRatio(1180), 0.56);
});

test('clamps and parses iPadOS top edge offset cleanly between 0 and 64 px', () => {
  assert.equal(parseTopEdgeOffset(''), 0);
  assert.equal(parseTopEdgeOffset('0'), 0);
  assert.equal(parseTopEdgeOffset('36'), 36);
  assert.equal(parseTopEdgeOffset('999'), 64);
  assert.equal(parseTopEdgeOffset('-12'), 0);
  assert.equal(parseTopEdgeOffset('not-a-number'), 0);
  assert.equal(clampTopEdgeOffset(24.4), 24);
});

test('computePortalDropdownPosition clamps fixed coordinates within viewport bounds with 8px padding', () => {
  // Trigger near right edge of iPad Split View (e.g. left=460 on 585px viewport)
  const nearRight = computePortalDropdownPosition(
    { left: 460, right: 560, bottom: 96 },
    272,
    585,
    820,
    8
  );
  assert.equal(nearRight.top, 100);
  assert.equal(nearRight.left + nearRight.width <= 585 - 8, true);
  assert.equal(nearRight.left >= 8, true);

  // Trigger near left edge of console pane on desktop (never clips negative or left)
  const nearLeft = computePortalDropdownPosition(
    { left: 2, right: 90, bottom: 96 },
    272,
    1180,
    820,
    8
  );
  assert.equal(nearLeft.left, 8);
  assert.equal(nearLeft.width, 272);
});

test('clamps and parses font size input cleanly between 8 and 24 px', () => {
  assert.equal(clampFontSize(4), 8);
  assert.equal(clampFontSize(8), 8);
  assert.equal(clampFontSize(14), 14);
  assert.equal(clampFontSize(24), 24);
  assert.equal(clampFontSize(99), 24);
  assert.equal(clampFontSize(Number.NaN), 14);

  assert.equal(parseFontSizeInput('8', 14), 8);
  assert.equal(parseFontSizeInput('3', 14), 8);
  assert.equal(parseFontSizeInput('-10', 14), 8);
  assert.equal(parseFontSizeInput('24', 14), 24);
  assert.equal(parseFontSizeInput('50', 14), 24);
  assert.equal(parseFontSizeInput(' 11 ', 14), 11);
  assert.equal(parseFontSizeInput('', 16), 16);
  assert.equal(parseFontSizeInput('abc', 10), 10);
});

