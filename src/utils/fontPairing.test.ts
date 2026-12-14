import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCombinedFontCssVars,
  isLikelyFontFile,
  loadSavedFontCombinationMode,
  loadSavedLatinFontMode,
  matchDriveFontFiles,
} from './fontPairing';

test('getCombinedFontCssVars selects Vazirmatn + Montserrat for fa default mode', () => {
  const vars = getCombinedFontCssVars('vazirmatn-montserrat', 'montserrat', 'fa');
  assert.match(vars.headingFont, /'Vazirmatn'/);
  assert.match(vars.headingFont, /'Montserrat'/);
  assert.equal(vars.headingFont, vars.bodyFont);
});

test('getCombinedFontCssVars prioritizes Latin font stack for tr and en LTR modes', () => {
  const trVars = getCombinedFontCssVars('vazirmatn-montserrat', 'montserrat', 'tr');
  const enVars = getCombinedFontCssVars('yekanbakh-vazirmatn', 'inter', 'en');
  assert.ok(trVars.headingFont.startsWith("'Montserrat'"));
  assert.ok(enVars.headingFont.startsWith("'Inter'"));
  assert.match(enVars.bodyFont, /'Vazirmatn'/);
});

test('matchDriveFontFiles ranks exact vazir and IRANSans ttf files highest', () => {
  const matched = matchDriveFontFiles([
    { id: '1', name: 'readme.txt', mimeType: 'text/plain' },
    { id: '2', name: 'Vazir-Light.woff', mimeType: 'font/woff' },
    { id: '3', name: 'vazir.ttf', mimeType: 'font/ttf' },
    { id: '4', name: 'IRANSans-Bold.otf', mimeType: 'font/otf' },
    { id: '5', name: 'IRANSans.ttf', mimeType: 'font/ttf' },
  ]);

  assert.equal(matched.fontCandidates.length, 4);
  assert.equal(matched.vazirFile?.id, '3');
  assert.equal(matched.iranSansFile?.id, '5');
  assert.equal(isLikelyFontFile({ id: '1', name: 'readme.txt', mimeType: 'text/plain' }), false);
});

test('font mode loaders safely fall back to RENOARMAN defaults outside browser storage', () => {
  assert.equal(loadSavedFontCombinationMode(), 'vazirmatn-montserrat');
  assert.equal(loadSavedLatinFontMode(), 'montserrat');
});
