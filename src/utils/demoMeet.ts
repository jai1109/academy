import type { BatchSlot } from '../types/academy';

// Strictly mirrored with firebase-blueprint.json & firestore.rules
export const GMEET_REGEX = /^$|^https:\/\/meet\.google\.com\/[a-z0-9-]+$/;

const MEET_CHARS = 'abcdefghijkmnopqrstuvwxyz';

function randomGroup(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += MEET_CHARS[bytes[i] % MEET_CHARS.length];
  }
  return out;
}

export function generateGoogleMeetLink(): string {
  return `https://meet.google.com/${randomGroup(3)}-${randomGroup(4)}-${randomGroup(3)}`;
}

export function normalizeGoogleMeetLink(raw: string): string {
  return raw.trim().toLowerCase().slice(0, 160);
}

export function isValidGoogleMeetLink(url: string): boolean {
  return GMEET_REGEX.test(url);
}

interface SlotWindow {
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  shortLabel: string;
}

const SLOT_WINDOWS: Record<BatchSlot, SlotWindow> = {
  'Morning (7:00–9:00 AM)': {
    startHour: 7,
    startMinute: 0,
    endHour: 9,
    endMinute: 0,
    shortLabel: '7:00 AM',
  },
  'After-School (3:30–5:30 PM)': {
    startHour: 15,
    startMinute: 30,
    endHour: 17,
    endMinute: 30,
    shortLabel: '3:30 PM',
  },
  'Evening (6:00–8:00 PM)': {
    startHour: 18,
    startMinute: 0,
    endHour: 20,
    endMinute: 0,
    shortLabel: '6:00 PM',
  },
  'Weekend (Sat–Sun)': {
    startHour: 9,
    startMinute: 0,
    endHour: 18,
    endMinute: 0,
    shortLabel: '9:00 AM',
  },
};

export interface DemoJoinState {
  phase: 'upcoming' | 'live' | 'ended';
  canJoinNow: boolean;
  label: string;
}

const EARLY_JOIN_MINUTES = 15;

export function getDemoJoinState(
  preferredDate: string,
  preferredTimeSlot: BatchSlot,
  nowMs: number = Date.now()
): DemoJoinState {
  const parts = preferredDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return { phase: 'live', canJoinNow: true, label: 'Join Google Meet' };
  }
  const [year, month, day] = parts;
  const win = SLOT_WINDOWS[preferredTimeSlot] ?? SLOT_WINDOWS['Evening (6:00–8:00 PM)'];

  const startMs = new Date(year, month - 1, day, win.startHour, win.startMinute, 0, 0).getTime();
  const openMs = startMs - EARLY_JOIN_MINUTES * 60 * 1000;
  const endMs = new Date(year, month - 1, day, win.endHour, win.endMinute, 0, 0).getTime();

  if (nowMs >= openMs && nowMs <= endMs) {
    return {
      phase: 'live',
      canJoinNow: true,
      label: nowMs < startMs ? 'Room open · Starting soon' : 'Live now',
    };
  }

  if (nowMs < openMs) {
    const diffMin = Math.ceil((openMs - nowMs) / 60000);
    if (diffMin < 60) {
      return {
        phase: 'upcoming',
        canJoinNow: false,
        label: `Join button opens in ${diffMin}m`,
      };
    }
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) {
      const remMin = diffMin % 60;
      return {
        phase: 'upcoming',
        canJoinNow: false,
        label:
          remMin > 0
            ? `Opens in ${diffHours}h ${remMin}m`
            : `Opens in ${diffHours}h`,
      };
    }
    return {
      phase: 'upcoming',
      canJoinNow: false,
      label: `Opens ${preferredDate} at ${win.shortLabel}`,
    };
  }

  return {
    phase: 'ended',
    canJoinNow: false,
    label: 'Scheduled slot has passed',
  };
}

export function formatTime12h(timeStr: string): string {
  const [hRaw, mRaw] = timeStr.split(':').map(Number);
  if (!Number.isFinite(hRaw) || !Number.isFinite(mRaw)) return timeStr;
  const suffix = hRaw >= 12 ? 'PM' : 'AM';
  const hour12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${hour12}:${String(mRaw).padStart(2, '0')} ${suffix}`;
}

export function getScheduledTimeJoinState(
  dateStr: string,
  timeStr: string,
  durationMinutes: number = 45,
  nowMs: number = Date.now()
): DemoJoinState {
  const dateParts = dateStr.split('-').map(Number);
  const timeParts = timeStr.split(':').map(Number);
  if (
    dateParts.length !== 3 ||
    timeParts.length !== 2 ||
    dateParts.some((n) => !Number.isFinite(n)) ||
    timeParts.some((n) => !Number.isFinite(n))
  ) {
    return { phase: 'live', canJoinNow: true, label: 'Join Google Meet' };
  }

  const [year, month, day] = dateParts;
  const [hour, minute] = timeParts;
  const safeDuration = Math.max(15, Math.min(180, durationMinutes || 45));

  const startMs = new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
  const openMs = startMs - EARLY_JOIN_MINUTES * 60 * 1000;
  const endMs = startMs + safeDuration * 60 * 1000;

  if (nowMs >= openMs && nowMs <= endMs) {
    return {
      phase: 'live',
      canJoinNow: true,
      label: nowMs < startMs ? 'Room open · Starting soon' : 'Live now',
    };
  }

  if (nowMs < openMs) {
    const diffMin = Math.ceil((openMs - nowMs) / 60000);
    if (diffMin < 60) {
      return {
        phase: 'upcoming',
        canJoinNow: false,
        label: `Join opens in ${diffMin}m`,
      };
    }
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) {
      const remMin = diffMin % 60;
      return {
        phase: 'upcoming',
        canJoinNow: false,
        label: remMin > 0 ? `Opens in ${diffHours}h ${remMin}m` : `Opens in ${diffHours}h`,
      };
    }
    return {
      phase: 'upcoming',
      canJoinNow: false,
      label: `Opens ${dateStr} · ${formatTime12h(timeStr)}`,
    };
  }

  return {
    phase: 'ended',
    canJoinNow: false,
    label: 'Scheduled interview time passed',
  };
}

