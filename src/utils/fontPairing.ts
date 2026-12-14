import { Language } from '../types/store';

export interface DriveFontFile {
  id: string;
  name: string;
  mimeType?: string;
  size?: string;
  modifiedTime?: string;
}

export type FontCombinationMode =
  | 'vazirmatn-montserrat'
  | 'yekanbakh-vazirmatn'
  | 'vazirmatn-yekanbakh'
  | 'iransans-headings-vazir-body'
  | 'vazir-headings-iransans-body'
  | 'unified-blend';

export type LatinFontMode = 'montserrat' | 'inter' | 'plus-jakarta';

const FONT_EXTENSIONS = ['.ttf', '.otf', '.woff', '.woff2'];

export function isLikelyFontFile(file: DriveFontFile): boolean {
  const lowerName = file.name.toLowerCase().trim();
  const hasFontExt = FONT_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasFontMime = Boolean(
    file.mimeType &&
      (file.mimeType.includes('font') ||
        file.mimeType.includes('truetype') ||
        file.mimeType.includes('opentype') ||
        file.mimeType.includes('woff'))
  );
  const matchesTargetKeyword =
    lowerName.includes('vazir') ||
    lowerName.includes('iransans') ||
    lowerName.includes('iran-sans') ||
    lowerName.includes('iran_sans');

  return hasFontExt || hasFontMime || matchesTargetKeyword;
}

function scoreFontCandidate(file: DriveFontFile, target: 'vazir' | 'iransans'): number {
  const lower = file.name.toLowerCase().trim();
  let score = 0;

  if (target === 'iransans') {
    if (lower === 'iransans.ttf') score += 100;
    if (lower.startsWith('iransans')) score += 60;
    if (lower.includes('iransans') || lower.includes('iran-sans') || lower.includes('iran_sans')) {
      score += 40;
    }
  } else {
    if (lower === 'vazir.ttf' || lower === 'vazirmatn.ttf') score += 100;
    if (lower.startsWith('vazir')) score += 60;
    if (lower.includes('vazir')) score += 40;
  }

  if (lower.endsWith('.ttf')) score += 25;
  else if (lower.endsWith('.woff2')) score += 20;
  else if (lower.endsWith('.woff')) score += 15;
  else if (lower.endsWith('.otf')) score += 10;

  if (lower.includes('regular') || lower.includes('medium') || lower.includes('normal')) {
    score += 12;
  }

  return score;
}

/**
 * Pure helper that inspects a list of Google Drive files and picks the best
 * match for `vazir` and `IRANSans.ttf`, plus returns all candidate font files.
 */
export function matchDriveFontFiles(files: DriveFontFile[]): {
  vazirFile: DriveFontFile | null;
  iranSansFile: DriveFontFile | null;
  fontCandidates: DriveFontFile[];
} {
  const fontCandidates = files.filter(isLikelyFontFile);

  const vazirMatches = fontCandidates
    .filter((f) => f.name.toLowerCase().includes('vazir'))
    .sort((a, b) => scoreFontCandidate(b, 'vazir') - scoreFontCandidate(a, 'vazir'));

  const iranSansMatches = fontCandidates
    .filter((f) => {
      const lower = f.name.toLowerCase();
      return (
        lower.includes('iransans') ||
        lower.includes('iran-sans') ||
        lower.includes('iran_sans')
      );
    })
    .sort((a, b) => scoreFontCandidate(b, 'iransans') - scoreFontCandidate(a, 'iransans'));

  return {
    vazirFile: vazirMatches[0] ?? null,
    iranSansFile: iranSansMatches[0] ?? null,
    fontCandidates,
  };
}

/**
 * Computes CSS custom property font stacks for RENOARMAN / رنوآرمان:
 * - Vazirmatn for Persian text + Montserrat for Latin brand text, model codes, and numbers
 * - Supports admin font switcher presets & Google Drive fonts inside /admin
 */
export function getCombinedFontCssVars(
  mode: FontCombinationMode,
  latinMode: LatinFontMode = 'montserrat',
  lang: Language = 'fa'
): {
  headingFont: string;
  bodyFont: string;
  sansFont: string;
} {
  const latinPrimary =
    latinMode === 'plus-jakarta'
      ? "'Plus Jakarta Sans', 'Montserrat'"
      : latinMode === 'inter'
      ? "'Inter', 'Montserrat'"
      : "'Montserrat'";

  // When viewing Turkish or English (LTR), prioritize Latin stack with Vazirmatn fallback
  if (lang === 'tr' || lang === 'en') {
    const stack = `${latinPrimary}, 'Vazirmatn', system-ui, -apple-system, sans-serif`;
    return {
      headingFont: stack,
      bodyFont: stack,
      sansFont: stack,
    };
  }

  if (mode === 'vazirmatn-montserrat') {
    const stack = `'Vazirmatn', 'DriveVazir', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
    return {
      headingFont: stack,
      bodyFont: stack,
      sansFont: stack,
    };
  }

  if (mode === 'yekanbakh-vazirmatn') {
    const heading = `'Yekan Bakh', 'YekanBakh', 'DriveIRANSans', 'Vazirmatn', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
    const body = `'Vazirmatn', 'DriveVazir', 'Yekan Bakh', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
    return {
      headingFont: heading,
      bodyFont: body,
      sansFont: body,
    };
  }

  if (mode === 'vazirmatn-yekanbakh') {
    const heading = `'Vazirmatn', 'DriveVazir', 'Yekan Bakh', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
    const body = `'Yekan Bakh', 'YekanBakh', 'Vazirmatn', 'DriveVazir', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
    return {
      headingFont: heading,
      bodyFont: body,
      sansFont: body,
    };
  }

  if (mode === 'vazir-headings-iransans-body') {
    const heading = `'DriveVazir', 'Vazirmatn', 'DriveIRANSans', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
    const body = `'DriveIRANSans', 'DriveVazir', 'Vazirmatn', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
    return {
      headingFont: heading,
      bodyFont: body,
      sansFont: body,
    };
  }

  if (mode === 'unified-blend') {
    const unified = `'DriveIRANSans', 'DriveVazir', 'Vazirmatn', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
    return {
      headingFont: unified,
      bodyFont: unified,
      sansFont: unified,
    };
  }

  // Default ('iransans-headings-vazir-body'):
  const heading = `'DriveIRANSans', 'Yekan Bakh', 'Vazirmatn', 'DriveVazir', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
  const body = `'DriveVazir', 'Vazirmatn', 'DriveIRANSans', ${latinPrimary}, system-ui, -apple-system, sans-serif`;
  return {
    headingFont: heading,
    bodyFont: body,
    sansFont: body,
  };
}

const FONT_CACHE_NAME = 'renoarman-drive-fonts-v1';
const FONT_MODE_STORAGE_KEY = 'renoarman_font_combo_mode_v1';
const LATIN_FONT_STORAGE_KEY = 'renoarman_latin_font_mode_v1';

export async function registerFontBuffer(
  familyName: 'DriveVazir' | 'DriveIRANSans',
  buffer: ArrayBuffer
): Promise<void> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) {
    return;
  }

  for (const existing of Array.from(document.fonts)) {
    if (existing.family.replace(/['"]/g, '') === familyName) {
      document.fonts.delete(existing);
    }
  }

  const weights = ['400', '500', '600', '700', '800', '900'];
  for (const weight of weights) {
    const face = new FontFace(familyName, buffer.slice(0), {
      weight,
      style: 'normal',
      display: 'swap',
    });
    const loaded = await face.load();
    document.fonts.add(loaded);
  }
}

export async function saveFontBinaryOffline(
  familyName: 'DriveVazir' | 'DriveIRANSans',
  fileName: string,
  buffer: ArrayBuffer
): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    const cache = await caches.open(FONT_CACHE_NAME);
    const meta = new Headers({
      'Content-Type': 'font/ttf',
      'X-Drive-Font-Name': encodeURIComponent(fileName),
    });
    await cache.put(
      `/__drive_fonts__/${familyName}`,
      new Response(buffer.slice(0), { headers: meta })
    );
  } catch {
    // Ignore CacheStorage restrictions in sandboxed/private browsing iframes
  }
}

export async function restoreCachedDriveFonts(): Promise<{
  vazirName: string | null;
  iranSansName: string | null;
}> {
  const restored: { vazirName: string | null; iranSansName: string | null } = {
    vazirName: null,
    iranSansName: null,
  };

  try {
    if (typeof caches === 'undefined') return restored;
    const cache = await caches.open(FONT_CACHE_NAME);

    const vazirRes = await cache.match('/__drive_fonts__/DriveVazir');
    if (vazirRes) {
      const buf = await vazirRes.arrayBuffer();
      await registerFontBuffer('DriveVazir', buf);
      restored.vazirName = decodeURIComponent(
        vazirRes.headers.get('X-Drive-Font-Name') || 'vazir'
      );
    }

    const iranSansRes = await cache.match('/__drive_fonts__/DriveIRANSans');
    if (iranSansRes) {
      const buf = await iranSansRes.arrayBuffer();
      await registerFontBuffer('DriveIRANSans', buf);
      restored.iranSansName = decodeURIComponent(
        iranSansRes.headers.get('X-Drive-Font-Name') || 'IRANSans.ttf'
      );
    }
  } catch {
    // Ignore CacheStorage errors in restricted iframes
  }

  return restored;
}

export function applyCombinedTypography(
  mode: FontCombinationMode,
  latinMode: LatinFontMode = 'montserrat',
  lang: Language = 'fa'
): void {
  if (typeof document === 'undefined') return;
  const { headingFont, bodyFont, sansFont } = getCombinedFontCssVars(mode, latinMode, lang);
  const root = document.documentElement;
  root.style.setProperty('--font-heading', headingFont);
  root.style.setProperty('--font-body', bodyFont);
  root.style.setProperty('--font-sans', sansFont);

  try {
    localStorage.setItem(FONT_MODE_STORAGE_KEY, mode);
    localStorage.setItem(LATIN_FONT_STORAGE_KEY, latinMode);
  } catch {
    // ignore storage errors
  }
}

export function loadSavedFontCombinationMode(): FontCombinationMode {
  try {
    const saved = localStorage.getItem(FONT_MODE_STORAGE_KEY) as FontCombinationMode | null;
    if (
      saved === 'vazirmatn-montserrat' ||
      saved === 'yekanbakh-vazirmatn' ||
      saved === 'vazirmatn-yekanbakh' ||
      saved === 'iransans-headings-vazir-body' ||
      saved === 'vazir-headings-iransans-body' ||
      saved === 'unified-blend'
    ) {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'vazirmatn-montserrat';
}

export function loadSavedLatinFontMode(): LatinFontMode {
  try {
    const saved = localStorage.getItem(LATIN_FONT_STORAGE_KEY) as LatinFontMode | null;
    if (saved === 'montserrat' || saved === 'inter' || saved === 'plus-jakarta') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'montserrat';
}

