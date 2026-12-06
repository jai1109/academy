import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '../firebase';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/meetings.space.created',
] as const;

// In-memory cache only (never persisted to localStorage or sessionStorage)
let cachedMeetAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;

export function clearGoogleMeetAccessToken(): void {
  cachedMeetAccessToken = null;
  cachedTokenExpiresAt = 0;
}

export function hasGoogleMeetAccessToken(): boolean {
  return Boolean(cachedMeetAccessToken) && Date.now() < cachedTokenExpiresAt - 60_000;
}

function isPopupCancelError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const msg = err instanceof Error ? err.message : '';
  return (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    msg.includes('popup-closed-by-user') ||
    msg.includes('cancelled-popup-request')
  );
}

/**
 * Prompts the signed-in administrator to grant Google Meet space creation permission
 * and caches the OAuth access token strictly in memory.
 */
export async function connectGoogleMeet(loginHintEmail?: string | null): Promise<string> {
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    ...(loginHintEmail ? { login_hint: loginHintEmail } : {}),
    prompt: 'consent',
  });

  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain a Google Meet access token. Please try again.');
    }
    cachedMeetAccessToken = credential.accessToken;
    // Standard Google OAuth access tokens expire after ~1 hour
    cachedTokenExpiresAt = Date.now() + 50 * 60 * 1000;
    return cachedMeetAccessToken;
  } catch (err) {
    if (isPopupCancelError(err)) {
      throw new Error(
        'Google Meet sign-in popup was closed before completing permission. Please try again.'
      );
    }
    throw err instanceof Error
      ? err
      : new Error('Unable to connect Google Meet right now. Please try again.');
  }
}

interface MeetSpaceResponse {
  name?: string;
  meetingUri?: string;
  meetingCode?: string;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

async function postCreateSpace(
  accessToken: string,
  body: Record<string, unknown>
): Promise<{ status: number; data: MeetSpaceResponse }> {
  const res = await fetch('https://meet.googleapis.com/v2/spaces', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  let data: MeetSpaceResponse = {};
  try {
    data = (await res.json()) as MeetSpaceResponse;
  } catch {
    data = {};
  }
  return { status: res.status, data };
}

/**
 * Creates a real Google Meet room owned by the authenticated administrator (host).
 * Configured with TRUSTED access so the host starts immediately and uninvited guests
 * (students) must ask to join and be admitted by the host.
 * Falls back to default space config for personal Gmail accounts that enforce host-admit by default.
 */
export async function createRealGoogleMeetSpace(
  loginHintEmail?: string | null
): Promise<{ meetingUri: string; meetingCode: string; spaceName: string }> {
  let token = hasGoogleMeetAccessToken() ? cachedMeetAccessToken! : null;
  if (!token) {
    token = await connectGoogleMeet(loginHintEmail);
  }

  const trustedBody = {
    config: {
      accessType: 'TRUSTED',
      entryPointAccess: 'ALL',
    },
  };

  let attempt = await postCreateSpace(token, trustedBody);

  // Token expired or insufficient scope -> refresh once via popup
  if (attempt.status === 401 || attempt.status === 403) {
    clearGoogleMeetAccessToken();
    token = await connectGoogleMeet(loginHintEmail);
    attempt = await postCreateSpace(token, trustedBody);
  }

  // Some consumer Gmail accounts only accept the default space config (which still enforces host admission)
  if (attempt.status === 400) {
    attempt = await postCreateSpace(token, {});
  }

  if (attempt.status < 200 || attempt.status >= 300 || !attempt.data.meetingUri) {
    const apiMessage = attempt.data.error?.message;
    throw new Error(
      apiMessage
        ? `Google Meet could not create a room: ${apiMessage}`
        : 'Could not create a Google Meet room right now. Please try again or paste a link from meet.google.com/new.'
    );
  }

  const normalizedUri = attempt.data.meetingUri.trim().toLowerCase();
  return {
    meetingUri: normalizedUri,
    meetingCode: attempt.data.meetingCode ?? '',
    spaceName: attempt.data.name ?? '',
  };
}
