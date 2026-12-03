import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_THEMES,
  COMMENT_STYLE_PRESETS,
  getThemeById,
  normalizeCommentStylePreset,
  normalizeThemeId,
  resolveCommentStyle,
} from './themes';
import {
  BETTER_COMMENT_TAGS,
  classifyBetterComment,
  getBetterCommentClassName,
} from './betterComments';

test('APP_THEMES provides 11 distinct themes across notes, dark, and light categories', () => {
  assert.equal(APP_THEMES.length, 11);
  const ids = new Set(APP_THEMES.map((t) => t.id));
  assert.equal(ids.size, 11);
  const darkCount = APP_THEMES.filter((t) => t.mode === 'dark').length;
  const lightCount = APP_THEMES.filter((t) => t.mode === 'light').length;
  assert.equal(darkCount, 8);
  assert.equal(lightCount, 3);

  const notesCount = APP_THEMES.filter((t) => t.category === 'notes').length;
  const darkCategoryCount = APP_THEMES.filter((t) => t.category === 'dark').length;
  const lightCategoryCount = APP_THEMES.filter((t) => t.category === 'light').length;
  assert.equal(notesCount, 2);
  assert.equal(darkCategoryCount, 7);
  assert.equal(lightCategoryCount, 2);
});

test('normalizeThemeId migrates legacy dark/light values, supports new themes, and falls back safely', () => {
  assert.equal(normalizeThemeId('dark'), 'github-dark');
  assert.equal(normalizeThemeId('light'), 'github-light');
  assert.equal(normalizeThemeId('notes-dark'), 'notes-dark');
  assert.equal(normalizeThemeId('notes-light'), 'notes-light');
  assert.equal(normalizeThemeId('catppuccin-mocha'), 'catppuccin-mocha');
  assert.equal(normalizeThemeId('tokyo-night'), 'tokyo-night');
  assert.equal(normalizeThemeId('gruvbox-dark'), 'gruvbox-dark');
  assert.equal(normalizeThemeId('dracula'), 'dracula');
  assert.equal(normalizeThemeId('nord'), 'nord');
  assert.equal(normalizeThemeId('monokai'), 'monokai');
  assert.equal(normalizeThemeId('solarized-light'), 'solarized-light');
  assert.equal(normalizeThemeId('unknown-theme'), 'github-dark');
  assert.equal(normalizeThemeId(null), 'github-dark');
});

test('getThemeById returns complete theme tokens and rich multi-color syntax palettes', () => {
  for (const theme of APP_THEMES) {
    const resolved = getThemeById(theme.id);
    assert.equal(resolved.id, theme.id);
    assert.match(resolved.ui.bgApp, /^#[0-9A-Fa-f]{6}$/);
    assert.match(resolved.ui.themeColorMeta, /^#[0-9A-Fa-f]{6}$/);
    assert.equal(resolved.swatches.length, 3);
  }

  for (const richId of ['notes-dark', 'notes-light', 'catppuccin-mocha', 'tokyo-night', 'gruvbox-dark'] as const) {
    const t = getThemeById(richId);
    const tokenColors = new Set([
      t.syntax.controlKeyword ?? t.syntax.keyword,
      t.syntax.type,
      t.syntax.fn,
      t.syntax.string,
      t.syntax.comment,
    ]);
    assert.ok(
      tokenColors.size >= 5,
      `Expected ${richId} to assign 5 distinct colors across controlKeyword/type/fn/string/comment`
    );
  }
});

test('comment style presets normalize safely and study-notes themes default to upright readable comments', () => {
  assert.equal(COMMENT_STYLE_PRESETS.length, 5);
  assert.equal(normalizeCommentStylePreset('amber'), 'amber');
  assert.equal(normalizeCommentStylePreset('contrast'), 'contrast');
  assert.equal(normalizeCommentStylePreset('emerald'), 'emerald');
  assert.equal(normalizeCommentStylePreset('cyan'), 'cyan');
  assert.equal(normalizeCommentStylePreset('invalid'), 'theme');
  assert.equal(normalizeCommentStylePreset(null), 'theme');

  const darkTheme = getThemeById('github-dark');
  const lightTheme = getThemeById('github-light');
  const notesDark = getThemeById('notes-dark');
  const notesLight = getThemeById('notes-light');

  assert.deepEqual(resolveCommentStyle(darkTheme, 'theme', true), {
    color: darkTheme.syntax.comment,
    fontStyle: 'italic',
  });
  assert.deepEqual(resolveCommentStyle(notesDark, 'theme', true), {
    color: notesDark.syntax.comment,
    fontStyle: 'normal',
  });
  assert.deepEqual(resolveCommentStyle(notesLight, 'theme', true), {
    color: notesLight.syntax.comment,
    fontStyle: 'normal',
  });
  assert.deepEqual(resolveCommentStyle(darkTheme, 'amber', false), {
    color: '#FCD34D',
    fontStyle: 'normal',
  });
  assert.deepEqual(resolveCommentStyle(lightTheme, 'amber', false), {
    color: '#92400E',
    fontStyle: 'normal',
  });
  assert.notEqual(
    resolveCommentStyle(darkTheme, 'contrast', true).color,
    resolveCommentStyle(lightTheme, 'contrast', true).color
  );
});

test('classifyBetterComment recognizes study-note tags and leaves ordinary comments untouched', () => {
  assert.equal(BETTER_COMMENT_TAGS.length, 6);
  assert.equal(classifyBetterComment('// ! Не забыть free(ptr)'), 'alert');
  assert.equal(classifyBetterComment('// !! Критический случай'), 'alert');
  assert.equal(classifyBetterComment('// ? Почему O(N log N)'), 'question');
  assert.equal(classifyBetterComment('// * *(a + i) == a[i]'), 'highlight');
  assert.equal(classifyBetterComment('// TODO: дописать ввод'), 'todo');
  assert.equal(classifyBetterComment('// FIXME - проверить цикл'), 'todo');
  assert.equal(classifyBetterComment('// ДЗ: решить задачу 3'), 'todo');
  assert.equal(classifyBetterComment('// # Указатели и массивы'), 'heading');
  assert.equal(classifyBetterComment('// === Тема 4 ==='), 'heading');
  assert.equal(classifyBetterComment('// // old_fn();'), 'strikethrough');

  assert.equal(classifyBetterComment('// Обычный комментарий конспекта'), null);
  assert.equal(classifyBetterComment('//'), null);
  assert.equal(classifyBetterComment('not a comment'), null);
  assert.equal(classifyBetterComment('//!important'), null);

  assert.equal(getBetterCommentClassName('alert', 'dark'), 'cm-bc-alert-dark');
  assert.equal(getBetterCommentClassName('heading', 'light'), 'cm-bc-heading-light');
});
