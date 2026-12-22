/**
 * Pure release-packaging validation rules shared between the automated
 * website .zip packager (scripts/package-web-release.mjs) and unit tests.
 */

export const FORBIDDEN_RELEASE_SEGMENTS = [
  'node_modules',
  '.git',
  '.playwright-cli',
  'dev-dist',
  'release',
  '__tests__',
];

export const FORBIDDEN_RELEASE_FILENAMES = [
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  'keystore.properties',
  '.DS_Store',
  'Thumbs.db',
];

export const FORBIDDEN_RELEASE_EXTENSIONS = [
  '.map',
  '.jks',
  '.keystore',
  '.p12',
  '.pem',
  '.key',
  '.test.ts',
  '.test.tsx',
  '.spec.ts',
];

/**
 * Returns true if a relative POSIX path inside the web release bundle
 * must be excluded from the deployable website .zip archive.
 */
export function isExcludedFromWebRelease(
  relativePosixPath: string,
  referencedAssets: ReadonlySet<string> = new Set(),
): boolean {
  const normalized = relativePosixPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized.split('/');
  const filename = parts[parts.length - 1] ?? '';

  for (const seg of parts) {
    if (FORBIDDEN_RELEASE_SEGMENTS.includes(seg)) {
      return true;
    }
  }

  if (FORBIDDEN_RELEASE_FILENAMES.includes(filename)) {
    return true;
  }

  // Block any hidden env file except cpanel.env.example
  if (filename.startsWith('.env') && !filename.endsWith('.example')) {
    return true;
  }

  const lower = normalized.toLowerCase();
  for (const ext of FORBIDDEN_RELEASE_EXTENSIONS) {
    if (lower.endsWith(ext)) {
      return true;
    }
  }

  // Exclude unreferenced raw raster images (e.g. uploaded design mockups in assets/aistudio/*.jpg)
  if ((lower.endsWith('.jpg') || lower.endsWith('.jpeg')) && !referencedAssets.has(normalized)) {
    return true;
  }

  return false;
}

/**
 * Extracts all local /assets/... image paths referenced in source or HTML text.
 */
export function extractReferencedAssetPaths(content: string): string[] {
  const matches = new Set<string>();
  const regex = /\/?(assets\/[a-zA-Z0-9_\-./]+\.(?:webp|svg|png|jpg|jpeg))/g;
  let match: RegExpExecArray | null = regex.exec(content);
  while (match !== null) {
    matches.add(match[1]);
    match = regex.exec(content);
  }
  return Array.from(matches).sort();
}

/**
 * Checks whether a list of referenced assets are all present in the staged web release.
 */
export function findMissingReferencedAssets(
  referencedAssets: readonly string[],
  stagedFiles: ReadonlySet<string>,
): string[] {
  return referencedAssets.filter((asset) => !stagedFiles.has(asset));
}

/**
 * Inspects file paths and optional config text to ensure zero credentials
 * or private Android signing secrets leak into the website .zip release.
 */
export function auditStagedReleasePaths(stagedFiles: readonly string[]): string[] {
  const violations: string[] = [];
  for (const file of stagedFiles) {
    const normalized = file.replace(/\\/g, '/').replace(/^\/+/, '');
    const base = normalized.split('/').pop() ?? '';
    if (
      (base.startsWith('.env') && !base.endsWith('.example')) ||
      base === 'keystore.properties' ||
      normalized.endsWith('.jks') ||
      normalized.endsWith('.keystore') ||
      normalized.startsWith('node_modules/') ||
      normalized.startsWith('.git/')
    ) {
      violations.push(normalized);
    }
  }
  return violations;
}

export interface AndroidReleaseMetadata {
  capacitorAppId: string;
  gradleApplicationId: string;
  gradleVersionCode: number;
  gradleVersionName: string;
  twaPackageId: string;
  twaVersionCode: number;
  twaVersionName: string;
  assetLinksPackageName: string;
  hasGooglePlayFlavor: boolean;
  hasCafeBazaarFlavor: boolean;
}

/**
 * Validates that Capacitor, Gradle, TWA, and Digital Asset Links share one
 * consistent package ID, positive versionCode, semantic versionName, and both
 * store product flavors (googlePlay + cafeBazaar).
 */
export function validateAndroidReleaseConsistency(meta: AndroidReleaseMetadata): string[] {
  const issues: string[] = [];
  const expectedId = meta.capacitorAppId.trim();

  if (!expectedId) {
    issues.push('Missing Capacitor appId');
  }
  if (meta.gradleApplicationId !== expectedId) {
    issues.push(
      `Gradle applicationId (${meta.gradleApplicationId}) does not match Capacitor appId (${expectedId})`,
    );
  }
  if (meta.twaPackageId !== expectedId) {
    issues.push(`TWA packageId (${meta.twaPackageId}) does not match Capacitor appId (${expectedId})`);
  }
  if (meta.assetLinksPackageName !== expectedId) {
    issues.push(
      `assetlinks.json package_name (${meta.assetLinksPackageName}) does not match Capacitor appId (${expectedId})`,
    );
  }
  if (!Number.isInteger(meta.gradleVersionCode) || meta.gradleVersionCode < 1) {
    issues.push('Gradle versionCode must be a positive integer');
  }
  if (meta.gradleVersionCode !== meta.twaVersionCode) {
    issues.push(
      `Gradle versionCode (${meta.gradleVersionCode}) does not match TWA appVersionCode (${meta.twaVersionCode})`,
    );
  }
  if (!/^\d+\.\d+\.\d+/.test(meta.gradleVersionName)) {
    issues.push(`Gradle versionName (${meta.gradleVersionName}) must follow semver (e.g. 1.1.0)`);
  }
  if (meta.gradleVersionName !== meta.twaVersionName) {
    issues.push(
      `Gradle versionName (${meta.gradleVersionName}) does not match TWA appVersionName (${meta.twaVersionName})`,
    );
  }
  if (!meta.hasGooglePlayFlavor) {
    issues.push('Missing googlePlay product flavor in android/app/build.gradle');
  }
  if (!meta.hasCafeBazaarFlavor) {
    issues.push('Missing cafeBazaar product flavor in android/app/build.gradle');
  }

  return issues;
}

/**
 * Scans tracked Gradle/JSON config text for accidentally hardcoded database
 * passwords, private keys, or Android keystore passwords.
 */
export function auditTextForHardcodedSecrets(text: string): string[] {
  const findings: string[] = [];
  const checks: Array<{ label: string; regex: RegExp }> = [
    {
      label: 'Hardcoded Android storePassword literal',
      regex: /^\s*storePassword(?:\s*=\s*|\s+)["'](?!REPLACE_WITH_)[^"'\r\n]{4,}["']/m,
    },
    {
      label: 'Hardcoded Android keyPassword literal',
      regex: /^\s*keyPassword(?:\s*=\s*|\s+)["'](?!REPLACE_WITH_)[^"'\r\n]{4,}["']/m,
    },
    {
      label: 'Hardcoded DB_PASS secret',
      regex: /^\s*DB_PASS\s*=\s*(?!REPLACE_WITH_|your_|example|change_me|\$\{)[^\s"'#\r\n]{4,}/im,
    },
    {
      label: 'Embedded private key PEM block',
      regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    },
  ];

  for (const check of checks) {
    if (check.regex.test(text)) {
      findings.push(check.label);
    }
  }
  return findings;
}

export interface GitHubReleaseArtifactManifest {
  tag: string;
  webZipCanonical: string;
  webZipVersioned: string;
  googlePlayAab: string;
  cafeBazaarAab: string;
  cafeBazaarReleaseApk: string;
  installableApk: string;
  canonicalChecksumsFile: string;
  checksumsFile: string;
}

/**
 * Generates canonical GitHub Release asset filenames for a given semantic version.
 */
export function buildGitHubReleaseArtifactNames(versionName: string): GitHubReleaseArtifactManifest {
  const clean = versionName.trim().replace(/^v/i, '');
  const tag = `v${clean}`;
  return {
    tag,
    webZipCanonical: 'renoarman-web-release.zip',
    webZipVersioned: `renoarman-web-release-${tag}.zip`,
    googlePlayAab: `renoarman-google-play-${tag}.aab`,
    cafeBazaarAab: `renoarman-cafe-bazaar-${tag}.aab`,
    cafeBazaarReleaseApk: `renoarman-cafe-bazaar-${tag}-release.apk`,
    installableApk: `renoarman-${tag}-installable.apk`,
    canonicalChecksumsFile: 'SHA256SUMS.txt',
    checksumsFile: `renoarman-${tag}-SHA256SUMS.txt`,
  };
}

/**
 * Increments a strict MAJOR.MINOR.PATCH semantic version by +1 patch
 * (e.g. 10.0.1 -> 10.0.2 -> 10.0.3).
 */
export function bumpPatchSemver(versionName: string): string {
  const clean = versionName.trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(clean);
  if (!match) {
    throw new Error(`Invalid semantic versionName for patch bump: ${versionName}`);
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  return `${major}.${minor}.${patch + 1}`;
}

export interface AutoVersionBumpGuardInput {
  refType: string;
  commitMessage: string;
  existingHeadTags: readonly string[];
  skipBumpInput?: boolean;
  explicitVersionInput?: boolean;
}

/**
 * Guards automated CI release runs against infinite bump/tag loops.
 * Returns true whenever the workflow must reuse the checked-out version
 * instead of incrementing patch versionName and versionCode again.
 */
export function shouldSkipAutoVersionBump(input: AutoVersionBumpGuardInput): boolean {
  if (input.skipBumpInput) return true;
  if (input.explicitVersionInput) return true;
  if (input.refType === 'tag') return true;

  const subject = (input.commitMessage || '').trim();
  if (
    /^chore\(release\):/i.test(subject) ||
    /\[skip\s+(?:ci|bump|release)\]/i.test(subject)
  ) {
    return true;
  }

  if (input.existingHeadTags.some((tag) => /^v\d+\.\d+\.\d+/.test(tag.trim()))) {
    return true;
  }

  return false;
}

/**
 * Parses default versionCode and versionName from android/app/build.gradle
 * supporting both CI env-override defaults and literal declarations.
 */
export function parseGradleVersionDefaults(gradleText: string): {
  versionCode: number;
  versionName: string;
} {
  const codeMatch =
    gradleText.match(/ANDROID_VERSION_CODE"\)\s*\?:\s*"(\d+)"/) ||
    gradleText.match(/versionCode\s+(\d+)/);
  const nameMatch =
    gradleText.match(/ANDROID_VERSION_NAME"\)\s*\?:\s*"([^"]+)"/) ||
    gradleText.match(/versionName\s+["']([^"']+)["']/);
  return {
    versionCode: codeMatch ? Number(codeMatch[1]) : 0,
    versionName: nameMatch ? nameMatch[1] : '',
  };
}

/**
 * Verifies that .gitignore blocks all secret files, keystores, and build outputs.
 */
export function auditGitignoreForSecrets(gitignoreText: string): string[] {
  const requiredRules = [
    '.env',
    'keystore.properties',
    '*.jks',
    '*.keystore',
    'release/',
    'dist/',
    'node_modules/',
  ];
  return requiredRules.filter((rule) => !gitignoreText.includes(rule));
}



