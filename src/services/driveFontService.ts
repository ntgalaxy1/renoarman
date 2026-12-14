import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  DriveFontFile,
  matchDriveFontFiles,
  registerFontBuffer,
  saveFontBinaryOffline,
} from '../utils/fontPairing';

export const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));

// Strictly in-memory OAuth access token caching (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function initDriveAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInWithGoogleDrive(): Promise<{
  user: User;
  accessToken: string;
} | null> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to obtain Google Drive access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function getDriveAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export async function signOutGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}

export async function searchDriveFonts(accessToken: string): Promise<{
  vazirFile: DriveFontFile | null;
  iranSansFile: DriveFontFile | null;
  fontCandidates: DriveFontFile[];
}> {
  const query = [
    'trashed = false',
    'and (',
    "name contains 'vazir' or name contains 'Vazir'",
    "or name contains 'iransans' or name contains 'IRANSans' or name contains 'IranSans'",
    "or name contains '.ttf' or name contains '.woff2' or name contains '.woff' or name contains '.otf'",
    ')',
  ].join(' ');

  const params = new URLSearchParams({
    q: query,
    pageSize: '100',
    fields: 'files(id,name,mimeType,size,modifiedTime)',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive API error (${res.status}): ${errText || res.statusText}`);
  }

  const data = (await res.json()) as { files?: DriveFontFile[] };
  const files = Array.isArray(data.files) ? data.files : [];
  return matchDriveFontFiles(files);
}

export async function downloadAndApplyDriveFont(
  accessToken: string,
  file: DriveFontFile,
  familyName: 'DriveVazir' | 'DriveIRANSans'
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    throw new Error(`Failed to download ${file.name} (${res.status})`);
  }

  const buffer = await res.arrayBuffer();
  await registerFontBuffer(familyName, buffer);
  await saveFontBinaryOffline(familyName, file.name, buffer);
}

