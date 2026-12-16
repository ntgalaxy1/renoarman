/**
 * RENOARMAN (رنوآرمان) — Automatic Dark-Studio Matching WebP Visual Generator
 * & Client-Side JPEG/PNG/WebP -> WebP Optimizer
 *
 * Palette lock matching the existing storefront:
 * - Deep matte studio backdrop: #0D0D0D -> #15171C
 * - Directional studio rim light: subtle warm gold & silver falloff
 * - Brushed steel / highlights: #B8B8B8 and #FFFFFF
 * - Renault metallic gold:      #F7C300 / amber shadow #C98A00
 * - Zero watermarks, zero grid clutter, zero unrequested overlaid text
 *
 * Structured storage paths matching PHP backend (`/api/admin/media/webp_storage.php`):
 * - Vehicles:   `/uploads/webp/vehicles/vehicle_<slug>.webp`
 * - Categories: `/uploads/webp/categories/category_<slug>.webp`
 * - Parts:      `/uploads/webp/parts/part_<slug>.webp`
 */

export type StudioVisualKind = 'vehicle' | 'category' | 'part';

export type StudioVisualArchetype =
  | 'suv'
  | 'hatchback'
  | 'sedan'
  | 'brakes'
  | 'suspension'
  | 'cooling'
  | 'electrical'
  | 'gearbox'
  | 'body'
  | 'engine';

export type SupportedUploadImageFormat = 'webp' | 'jpeg' | 'png';

export const MAX_ADMIN_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB raw JPEG/PNG/WebP

export interface StudioVisualMetadata {
  kind: StudioVisualKind;
  archetype: StudioVisualArchetype;
  safeSlug: string;
  storageFolder: string;
  publicPath: string;
  width: number;
  height: number;
  badgeText: string;
  primaryText: string;
  secondaryText: string;
  fallbackPresetPath: string;
}

export function resolveWebpStorageFolder(kind: StudioVisualKind): 'vehicles' | 'categories' | 'parts' {
  if (kind === 'vehicle') return 'vehicles';
  if (kind === 'category') return 'categories';
  return 'parts';
}

export function sanitizeStudioSlug(raw: string, fallback = 'renault-item'): string {
  const normalizedDigits = raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  const clean = normalizedDigits
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 60);
  return clean || fallback;
}

/**
 * Pure binary signature validator accepting strict WebP, JPEG, or PNG headers.
 */
export function validateImageFileHeader(bytes: Uint8Array): SupportedUploadImageFormat | null {
  if (!bytes || bytes.length < 12) return null;

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }

  return null;
}

export function detectStudioArchetype(
  kind: StudioVisualKind,
  hint: string
): StudioVisualArchetype {
  const h = hint.toLowerCase();
  if (kind === 'vehicle') {
    if (
      h.includes('suv') ||
      h.includes('duster') ||
      h.includes('koleos') ||
      h.includes('captur') ||
      h.includes('kaptur') ||
      h.includes('kadjar') ||
      h.includes('arkana') ||
      h.includes('austral') ||
      h.includes('rafale')
    ) {
      return 'suv';
    }
    if (
      h.includes('hatch') ||
      h.includes('clio') ||
      h.includes('sandero') ||
      h.includes('stepway') ||
      h.includes('twingo') ||
      h.includes('zoe')
    ) {
      return 'hatchback';
    }
    return 'sedan';
  }

  if (h.includes('brake') || h.includes('disc') || h.includes('rotor') || h.includes('pad') || h.includes('ترمز')) {
    return 'brakes';
  }
  if (h.includes('susp') || h.includes('shock') || h.includes('strut') || h.includes('steer') || h.includes('جلو') || h.includes('تعلیق')) {
    return 'suspension';
  }
  if (h.includes('cool') || h.includes('rad') || h.includes('hvac') || h.includes('filt') || h.includes('تهویه') || h.includes('رادیاتور')) {
    return 'cooling';
  }
  if (h.includes('elec') || h.includes('ign') || h.includes('sens') || h.includes('spark') || h.includes('ecu') || h.includes('برق') || h.includes('سنسور')) {
    return 'electrical';
  }
  if (h.includes('gear') || h.includes('trans') || h.includes('clutch') || h.includes('edc') || h.includes('گیربکس') || h.includes('کلاچ')) {
    return 'gearbox';
  }
  if (h.includes('body') || h.includes('light') || h.includes('lamp') || h.includes('mirror') || h.includes('بدنه') || h.includes('چراغ')) {
    return 'body';
  }
  return 'engine';
}

export function resolveStudioFallbackPreset(kind: StudioVisualKind, slug: string): string {
  const s = slug.toLowerCase();
  if (kind === 'vehicle') {
    if (s.includes('l90') || s.includes('logan')) return '/assets/renault/car_renault_l90.webp';
    if (s.includes('sandero')) return '/assets/renault/car_renault_sandero.webp';
    if (s.includes('stepway')) return '/assets/renault/car_renault_stepway.webp';
    if (s.includes('megane')) return '/assets/renault/car_renault_megane.webp';
    if (s.includes('talisman')) return '/assets/renault/car_renault_talisman.webp';
    if (s.includes('duster')) return '/assets/renault/car_renault_duster.webp';
    if (s.includes('koleos')) return '/assets/renault/car_renault_koleos.webp';
    if (s.includes('symbol')) return '/assets/renault/car_renault_symbol.webp';
    if (s.includes('fluence')) return '/assets/renault/car_renault_fluence.webp';
    if (s.includes('safrane')) return '/assets/renault/car_renault_safrane.webp';
    if (s.includes('scala')) return '/assets/renault/car_renault_scala.webp';
    if (s.includes('captur') || s.includes('kaptur')) return '/assets/renault/car_renault_captur.webp';
    return '/assets/renault/car_renault_megane.webp';
  }
  if (s.includes('brake') || s.includes('disc')) return '/assets/renault/cat_brakes.webp';
  if (s.includes('susp') || s.includes('shock') || s.includes('arm')) return '/assets/renault/cat_suspension.webp';
  if (s.includes('gear') || s.includes('trans') || s.includes('clutch')) return '/assets/renault/cat_gearbox.webp';
  if (s.includes('elec') || s.includes('ignit') || s.includes('sensor')) return '/assets/renault/cat_electrical.webp';
  if (s.includes('filter') || s.includes('cool') || s.includes('hvac')) return '/assets/renault/cat_cooling.webp';
  if (s.includes('body') || s.includes('cabin') || s.includes('mirror')) return '/assets/renault/cat_body.webp';
  return '/assets/renault/cat_engine.webp';
}

export function resolveStudioVisualMeta(
  kind: StudioVisualKind,
  slug: string,
  title: string,
  subtitle = ''
): StudioVisualMetadata {
  const safeSlug = sanitizeStudioSlug(slug || title);
  const isVehicle = kind === 'vehicle';
  const folder = resolveWebpStorageFolder(kind);
  const archetype = detectStudioArchetype(kind, `${safeSlug} ${title} ${subtitle}`);
  const badgeText =
    kind === 'vehicle'
      ? 'RENOARMAN · RENAULT STUDIO'
      : kind === 'category'
      ? 'RENOARMAN · OEM CATEGORY'
      : 'RENOARMAN · GENUINE PART';

  const cleanTitle = (title || safeSlug.replace(/[-_]+/g, ' ')).trim().slice(0, 38) || 'RENAULT OEM';
  const cleanSub = subtitle.trim().slice(0, 44);

  return {
    kind,
    archetype,
    safeSlug,
    storageFolder: `/uploads/webp/${folder}`,
    publicPath: `/uploads/webp/${folder}/${kind}_${safeSlug}.webp`,
    width: isVehicle ? 768 : 640,
    height: isVehicle ? 512 : 640,
    badgeText,
    primaryText: cleanTitle,
    secondaryText: cleanSub,
    fallbackPresetPath: resolveStudioFallbackPreset(kind, safeSlug),
  };
}

/**
 * Generates a cohesive, watermark-free, text-free dark-studio (`#0D0D0D`, `#F7C300`, `#C98A00`, `#FFFFFF`, `#B8B8B8`)
 * lightweight `.webp` data URL aligned with the Renoarman storefront visual language.
 */
export function generateDarkStudioWebpDataUrl(
  kind: StudioVisualKind,
  slug: string,
  title: string,
  subtitle = ''
): { publicPath: string; previewDataUrl: string } {
  const meta = resolveStudioVisualMeta(kind, slug, title, subtitle);

  if (typeof document === 'undefined') {
    return {
      publicPath: meta.fallbackPresetPath,
      previewDataUrl: meta.fallbackPresetPath,
    };
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = meta.width;
    canvas.height = meta.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        publicPath: meta.fallbackPresetPath,
        previewDataUrl: meta.fallbackPresetPath,
      };
    }

    const { width: w, height: h, archetype } = meta;

    // 1. Matte black studio cyclorama (#0D0D0D -> #15171C -> #090A0C)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#0D0D0D');
    bgGrad.addColorStop(0.55, '#15171C');
    bgGrad.addColorStop(1, '#090A0C');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Controlled directional studio rim light (warm gold + silver falloff)
    const spotGrad = ctx.createRadialGradient(w * 0.5, h * 0.36, 18, w * 0.5, h * 0.44, w * 0.56);
    spotGrad.addColorStop(0, 'rgba(247, 195, 0, 0.20)');
    spotGrad.addColorStop(0.45, 'rgba(201, 138, 0, 0.08)');
    spotGrad.addColorStop(1, 'rgba(13, 13, 13, 0)');
    ctx.fillStyle = spotGrad;
    ctx.fillRect(0, 0, w, h);

    // 3. Clean studio floor horizon reflection line (zero grid clutter, zero text)
    const floorY = Math.round(h * (kind === 'vehicle' ? 0.74 : 0.80));
    const floorGrad = ctx.createLinearGradient(w * 0.08, floorY, w * 0.92, floorY);
    floorGrad.addColorStop(0, 'rgba(247, 195, 0, 0)');
    floorGrad.addColorStop(0.5, 'rgba(247, 195, 0, 0.55)');
    floorGrad.addColorStop(1, 'rgba(247, 195, 0, 0)');
    ctx.strokeStyle = floorGrad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, floorY);
    ctx.lineTo(w * 0.92, floorY);
    ctx.stroke();

    const cx = w / 2;
    const cy = Math.round(h * 0.48);

    // 4. Tailored dark-studio automotive centerpiece (zero watermarks, zero overlaid text)
    if (kind === 'vehicle') {
      ctx.save();
      const shadowGrad = ctx.createRadialGradient(cx, floorY - 2, 24, cx, floorY - 2, w * 0.4);
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.94)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(cx, floorY - 2, w * 0.4, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      const roofHeight = archetype === 'suv' ? 204 : archetype === 'hatchback' ? 186 : 176;
      const rearShoulder = archetype === 'hatchback' ? 138 : archetype === 'suv' ? 156 : 116;
      const bodyGrad = ctx.createLinearGradient(cx - 270, floorY - roofHeight, cx + 270, floorY - 24);
      bodyGrad.addColorStop(0, '#363A45');
      bodyGrad.addColorStop(0.48, '#1B1E24');
      bodyGrad.addColorStop(1, '#0F1115');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#F7C300';
      ctx.lineWidth = 3.2;

      ctx.beginPath();
      ctx.moveTo(cx - 272, floorY - 34);
      ctx.lineTo(cx - 260, floorY - (archetype === 'suv' ? 104 : 84));
      ctx.quadraticCurveTo(cx - 210, floorY - rearShoulder, cx - 134, floorY - (rearShoulder + 8));
      ctx.quadraticCurveTo(cx - 64, floorY - roofHeight, cx + 56, floorY - (roofHeight - 2));
      ctx.quadraticCurveTo(cx + 136, floorY - (roofHeight - 8), cx + 196, floorY - 120);
      ctx.quadraticCurveTo(cx + 250, floorY - 106, cx + 270, floorY - 72);
      ctx.lineTo(cx + 272, floorY - 34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Brushed silver shoulder highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 210, floorY - 90);
      ctx.quadraticCurveTo(cx, floorY - 102, cx + 220, floorY - 88);
      ctx.stroke();

      // Tinted cabin greenhouse
      ctx.fillStyle = '#0C0D11';
      ctx.strokeStyle = 'rgba(184, 184, 184, 0.38)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 120, floorY - (rearShoulder + 2));
      ctx.quadraticCurveTo(cx - 54, floorY - (roofHeight - 16), cx + 48, floorY - (roofHeight - 18));
      ctx.quadraticCurveTo(cx + 116, floorY - (roofHeight - 20), cx + 162, floorY - 118);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp white LED headlamp & metallic gold DRL + amber tail light
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(cx + 236, floorY - 82, 20, 5.5, -0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F7C300';
      ctx.beginPath();
      ctx.ellipse(cx + 228, floorY - 73, 18, 4, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#C98A00';
      ctx.beginPath();
      ctx.ellipse(cx - 240, floorY - 80, 16, 5.5, 0.12, 0, Math.PI * 2);
      ctx.fill();

      // Brushed alloy wheels with radial metallic spokes & gold hubcap
      const wheelSpread = archetype === 'hatchback' ? 150 : 160;
      for (const wx of [cx - wheelSpread, cx + wheelSpread]) {
        const wy = floorY - 34;
        ctx.fillStyle = '#0A0B0D';
        ctx.beginPath();
        ctx.arc(wx, wy, 46, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7A808D';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#1D2028';
        ctx.beginPath();
        ctx.arc(wx, wy, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#B8B8B8';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.strokeStyle = '#B8B8B8';
        ctx.lineWidth = 2.4;
        for (let s = 0; s < 5; s += 1) {
          const ang = (Math.PI * 2 * s) / 5 - Math.PI / 2;
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + Math.cos(ang) * 26, wy + Math.sin(ang) * 26);
          ctx.stroke();
        }

        ctx.fillStyle = '#F7C300';
        ctx.beginPath();
        ctx.arc(wx, wy, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (archetype === 'brakes') {
      ctx.save();
      const rotorGrad = ctx.createRadialGradient(cx, cy, 48, cx, cy, 166);
      rotorGrad.addColorStop(0, '#242730');
      rotorGrad.addColorStop(0.55, '#545A68');
      rotorGrad.addColorStop(1, '#262932');
      ctx.fillStyle = rotorGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 162, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.8;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(247, 195, 0, 0.72)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 10; i += 1) {
        const a = (Math.PI * 2 * i) / 10;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 82, cy + Math.sin(a) * 82);
        ctx.lineTo(cx + Math.cos(a + 0.24) * 148, cy + Math.sin(a + 0.24) * 148);
        ctx.stroke();
      }

      const calGrad = ctx.createLinearGradient(cx + 72, cy - 130, cx + 175, cy + 60);
      calGrad.addColorStop(0, '#FFE066');
      calGrad.addColorStop(0.5, '#F7C300');
      calGrad.addColorStop(1, '#C98A00');
      ctx.fillStyle = calGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 170, -0.78, 0.56);
      ctx.arc(cx, cy, 114, 0.56, -0.78, true);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0D0D0D';
      ctx.beginPath();
      ctx.arc(cx, cy, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#C98A00';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 5; i += 1) {
        const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (archetype === 'suspension') {
      ctx.save();
      const rodGrad = ctx.createLinearGradient(cx - 22, cy, cx + 22, cy);
      rodGrad.addColorStop(0, '#3C404A');
      rodGrad.addColorStop(0.5, '#FFFFFF');
      rodGrad.addColorStop(1, '#2D3038');
      ctx.fillStyle = rodGrad;
      ctx.fillRect(cx - 20, cy - 168, 40, 336);

      const coilGrad = ctx.createLinearGradient(cx - 82, cy - 125, cx + 82, cy + 125);
      coilGrad.addColorStop(0, '#FFE066');
      coilGrad.addColorStop(0.5, '#F7C300');
      coilGrad.addColorStop(1, '#C98A00');
      ctx.strokeStyle = coilGrad;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 76, cy - 112);
      for (let i = 0; i < 5; i += 1) {
        const yTop = cy - 112 + i * 44;
        ctx.lineTo(cx + 76, yTop + 22);
        ctx.lineTo(cx - 76, yTop + 44);
      }
      ctx.stroke();

      ctx.fillStyle = '#181A20';
      ctx.strokeStyle = '#F7C300';
      ctx.lineWidth = 3;
      ctx.fillRect(cx - 74, cy - 172, 148, 28);
      ctx.strokeRect(cx - 74, cy - 172, 148, 28);
      ctx.fillRect(cx - 66, cy + 144, 132, 28);
      ctx.strokeStyle = '#B8B8B8';
      ctx.strokeRect(cx - 66, cy + 144, 132, 28);
      ctx.restore();
    } else if (archetype === 'cooling') {
      ctx.save();
      ctx.fillStyle = '#1B1E25';
      ctx.strokeStyle = '#B8B8B8';
      ctx.lineWidth = 3.5;
      ctx.fillRect(cx - 180, cy - 116, 360, 232);
      ctx.strokeRect(cx - 180, cy - 116, 360, 232);
      ctx.fillStyle = '#0D0D0D';
      ctx.fillRect(cx - 160, cy - 96, 320, 192);
      for (let i = 0; i < 9; i += 1) {
        const y = cy - 80 + i * 20;
        ctx.strokeStyle = i % 2 === 0 ? '#F7C300' : '#737988';
        ctx.lineWidth = i % 2 === 0 ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(cx - 148, y);
        ctx.lineTo(cx + 148, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#F7C300';
      ctx.fillRect(cx + 114, cy - 142, 42, 26);
      ctx.restore();
    } else if (archetype === 'electrical') {
      ctx.save();
      const altGrad = ctx.createRadialGradient(cx, cy, 36, cx, cy, 152);
      altGrad.addColorStop(0, '#323642');
      altGrad.addColorStop(1, '#14161B');
      ctx.fillStyle = altGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 148, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#C98A00';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#0D0D0D';
      ctx.beginPath();
      ctx.arc(cx, cy, 110, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#B8B8B8';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      const boltGrad = ctx.createLinearGradient(cx - 38, cy - 82, cx + 38, cy + 82);
      boltGrad.addColorStop(0, '#FFE46B');
      boltGrad.addColorStop(0.5, '#F7C300');
      boltGrad.addColorStop(1, '#C98A00');
      ctx.fillStyle = boltGrad;
      ctx.beginPath();
      ctx.moveTo(cx + 14, cy - 78);
      ctx.lineTo(cx - 42, cy + 8);
      ctx.lineTo(cx + 2, cy + 8);
      ctx.lineTo(cx - 18, cy + 78);
      ctx.lineTo(cx + 44, cy - 10);
      ctx.lineTo(cx + 0, cy - 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (archetype === 'body') {
      ctx.save();
      ctx.fillStyle = '#191C22';
      ctx.strokeStyle = '#B8B8B8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 184, cy + 48);
      ctx.lineTo(cx - 144, cy - 68);
      ctx.lineTo(cx + 76, cy - 112);
      ctx.lineTo(cx + 188, cy - 42);
      ctx.lineTo(cx + 158, cy + 74);
      ctx.lineTo(cx - 72, cy + 94);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#252932';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx - 46, cy - 8, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx + 74, cy - 20, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#B8B8B8';
      ctx.stroke();

      ctx.strokeStyle = '#F7C300';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 142, cy + 36);
      ctx.lineTo(cx - 60, cy + 68);
      ctx.lineTo(cx + 130, cy + 44);
      ctx.lineTo(cx + 166, cy - 26);
      ctx.stroke();
      ctx.restore();
    } else {
      // Precision brushed-steel OEM gear & metallic diamond emblem (zero text)
      ctx.save();
      const ringGrad = ctx.createLinearGradient(cx - 166, cy - 166, cx + 166, cy + 166);
      ringGrad.addColorStop(0, '#555B69');
      ringGrad.addColorStop(0.5, '#1D2027');
      ringGrad.addColorStop(1, '#3D424E');
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 160, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#C98A00';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(247, 195, 0, 0.65)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 20; i += 1) {
        const angle = (Math.PI * 2 * i) / 20;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * 136, cy + Math.sin(angle) * 136);
        ctx.lineTo(cx + Math.cos(angle) * 154, cy + Math.sin(angle) * 154);
        ctx.stroke();
      }

      ctx.fillStyle = '#0D0D0D';
      ctx.beginPath();
      ctx.arc(cx, cy, 122, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F7C300';
      ctx.lineWidth = 3;
      ctx.stroke();

      const goldGrad = ctx.createLinearGradient(cx - 68, cy - 92, cx + 68, cy + 92);
      goldGrad.addColorStop(0, '#FFE46B');
      goldGrad.addColorStop(0.45, '#F7C300');
      goldGrad.addColorStop(1, '#C98A00');
      ctx.strokeStyle = goldGrad;
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 82);
      ctx.lineTo(cx + 56, cy);
      ctx.lineTo(cx, cy + 82);
      ctx.lineTo(cx - 56, cy);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 50);
      ctx.lineTo(cx + 34, cy);
      ctx.lineTo(cx, cy + 50);
      ctx.lineTo(cx - 34, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    const dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (dataUrl && dataUrl.startsWith('data:image/webp')) {
      return {
        publicPath: meta.publicPath,
        previewDataUrl: dataUrl,
      };
    }
  } catch {
    // Graceful preset fallback if canvas WebP encoding is unavailable
  }

  return {
    publicPath: meta.fallbackPresetPath,
    previewDataUrl: meta.fallbackPresetPath,
  };
}

/**
 * Converts a validated JPEG, PNG, or WebP browser File into an optimized,
 * lightweight `.webp` data URL under `/uploads/webp/{vehicles|categories|parts}/`
 * for instant preview-mode persistence.
 */
export async function convertImageFileToWebpDataUrl(
  file: File,
  kind: StudioVisualKind,
  slugHint = ''
): Promise<{
  ok: boolean;
  publicPath?: string;
  previewDataUrl?: string;
  formatIn?: SupportedUploadImageFormat;
  error?: string;
}> {
  if (file.size > MAX_ADMIN_UPLOAD_IMAGE_BYTES) {
    return { ok: false, error: 'Image file must be 5 MB or smaller.' };
  }

  const headerBuf = await file.slice(0, 12).arrayBuffer();
  const formatIn = validateImageFileHeader(new Uint8Array(headerBuf));
  if (!formatIn) {
    return { ok: false, error: 'Only valid JPEG, PNG, or WebP image files are accepted.' };
  }

  const folder = resolveWebpStorageFolder(kind);
  const baseName = file.name.replace(/\.[^/.]+$/, '');
  const safeSlug = sanitizeStudioSlug(slugHint || baseName, kind);
  const publicPath = `/uploads/webp/${folder}/${kind}_${safeSlug}_${Date.now()}.webp`;

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { ok: false, error: 'Browser image converter is unavailable.' };
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image binary.'));
      el.src = rawDataUrl;
    });

    const maxW = kind === 'vehicle' ? 1024 : 960;
    const maxH = kind === 'vehicle' ? 768 : 960;
    const scale = Math.min(1, maxW / Math.max(1, img.naturalWidth), maxH / Math.max(1, img.naturalHeight));
    const dstW = Math.max(1, Math.round(img.naturalWidth * scale));
    const dstH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: true, publicPath, previewDataUrl: rawDataUrl, formatIn };
    }
    ctx.drawImage(img, 0, 0, dstW, dstH);
    const webpDataUrl = canvas.toDataURL('image/webp', 0.84);
    const finalUrl = webpDataUrl && webpDataUrl.startsWith('data:image/webp') ? webpDataUrl : rawDataUrl;

    return {
      ok: true,
      publicPath,
      previewDataUrl: finalUrl,
      formatIn,
    };
  } catch {
    return { ok: false, error: 'Failed to decode and convert uploaded image to WebP.' };
  }
}
