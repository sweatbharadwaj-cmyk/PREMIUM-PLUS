import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GLOBAL_APP_THEMES,
  THEME_FAMILIES,
  filterGlobalThemes,
  getGlobalThemeById,
  getGlobalThemeByIndex,
} from './themeCatalog';

test('GLOBAL_APP_THEMES provides at least 120 unique transparent glass themes with complete tokens', () => {
  assert.ok(GLOBAL_APP_THEMES.length >= 120, `Expected >= 120 themes, got ${GLOBAL_APP_THEMES.length}`);
  assert.ok(THEME_FAMILIES.includes('Glass'), 'Must include dedicated Transparent Glass family');
  const ids = new Set(GLOBAL_APP_THEMES.map((t) => t.id));
  assert.equal(ids.size, GLOBAL_APP_THEMES.length, 'Theme IDs must be unique');

  for (const theme of GLOBAL_APP_THEMES) {
    assert.ok(theme.name.length > 0);
    assert.ok(theme.pageBg.includes('gradient'));
    assert.ok(theme.deckBg.includes('gradient'));
    assert.ok(theme.glassBg.includes('gradient'));
    assert.ok(theme.glassActiveBg.includes('gradient'));
    assert.ok(theme.wingGradient.includes('gradient'));
  }
});

test('filterGlobalThemes filters by family and search query and includes both light and dark collections', () => {
  const darkThemes = GLOBAL_APP_THEMES.filter((t) => t.isDark);
  const lightThemes = GLOBAL_APP_THEMES.filter((t) => !t.isDark);
  assert.ok(darkThemes.length >= 20, 'Should provide rich dark themes');
  assert.ok(lightThemes.length >= 80, 'Should provide rich light themes');

  const gold = filterGlobalThemes('Gold');
  assert.ok(gold.length >= 10);
  assert.ok(gold.every((t) => t.family === 'Gold'));

  const cyber = filterGlobalThemes('All', 'cyber');
  assert.ok(cyber.length >= 1);
  assert.ok(cyber.some((t) => t.name.toLowerCase().includes('cyber')));

  assert.equal(getGlobalThemeById(gold[0].id).id, gold[0].id);
  assert.equal(getGlobalThemeByIndex(-1).id, GLOBAL_APP_THEMES[GLOBAL_APP_THEMES.length - 1].id);
  assert.ok(THEME_FAMILIES.includes('Midnight'));
});
