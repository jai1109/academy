export interface CountryDialOption {
  code: string;
  iso: string;
  label: string;
  placeholder: string;
  minDigits: number;
  maxDigits: number;
}

export const COUNTRY_DIAL_OPTIONS: CountryDialOption[] = [
  { code: '+91', iso: 'IN', label: 'IN (+91)', placeholder: '98765 43210', minDigits: 10, maxDigits: 10 },
  { code: '+1', iso: 'US', label: 'US/CA (+1)', placeholder: '415 555 0198', minDigits: 10, maxDigits: 10 },
  { code: '+44', iso: 'GB', label: 'UK (+44)', placeholder: '7700 900123', minDigits: 10, maxDigits: 10 },
  { code: '+971', iso: 'AE', label: 'UAE (+971)', placeholder: '50 123 4567', minDigits: 9, maxDigits: 9 },
  { code: '+65', iso: 'SG', label: 'SG (+65)', placeholder: '9123 4567', minDigits: 8, maxDigits: 8 },
  { code: '+61', iso: 'AU', label: 'AU (+61)', placeholder: '412 345 678', minDigits: 9, maxDigits: 9 },
  { code: '+49', iso: 'DE', label: 'DE (+49)', placeholder: '151 23456789', minDigits: 10, maxDigits: 11 },
  { code: '+60', iso: 'MY', label: 'MY (+60)', placeholder: '12 345 6789', minDigits: 9, maxDigits: 10 },
  { code: '+94', iso: 'LK', label: 'LK (+94)', placeholder: '71 234 5678', minDigits: 9, maxDigits: 9 },
  { code: '+977', iso: 'NP', label: 'NP (+977)', placeholder: '984 123 4567', minDigits: 10, maxDigits: 10 },
];

const E164_REGEX = /^\+[1-9][0-9]{6,14}$/;

export interface ParsedPhoneResult {
  valid: boolean;
  e164: string;
  display: string;
  error?: string;
}

/**
 * Normalizes and validates a user-entered phone number into strict E.164 format
 * required by Firebase Phone Authentication (e.g. +919876543210).
 */
export function parseAndValidatePhone(
  rawInput: string,
  selectedCountryCode: string
): ParsedPhoneResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, e164: '', display: '', error: 'Please enter your phone number.' };
  }

  // Allow user to type a full international number starting with + or 00 directly
  if (trimmed.startsWith('+') || trimmed.startsWith('00')) {
    const digits = trimmed.replace(/\D/g, '').replace(/^00/, '');
    const e164 = `+${digits}`;
    if (!E164_REGEX.test(e164)) {
      return {
        valid: false,
        e164: '',
        display: '',
        error: 'Enter a valid international phone number (7–15 digits including country code).',
      };
    }
    if (e164.startsWith('+91') && digits.length !== 12) {
      return {
        valid: false,
        e164: '',
        display: '',
        error: 'Indian mobile numbers (+91) must have exactly 10 digits after +91.',
      };
    }
    if (e164.startsWith('+91') && !/^[6-9]/.test(digits.slice(2))) {
      return {
        valid: false,
        e164: '',
        display: '',
        error: 'Indian mobile numbers (+91) must start with 6, 7, 8, or 9.',
      };
    }
    if (e164.startsWith('+1') && digits.length !== 11) {
      return {
        valid: false,
        e164: '',
        display: '',
        error: 'US/Canada numbers (+1) must have exactly 10 digits after +1.',
      };
    }
    if (/^(\d)\1{6,}$/.test(digits.slice(-Math.min(digits.length, 10)))) {
      return {
        valid: false,
        e164: '',
        display: '',
        error: 'Please enter a real mobile number capable of receiving SMS.',
      };
    }
    return { valid: true, e164, display: e164 };
  }

  // Strip non-digits and leading trunk 0 (e.g., 09876543210 -> 9876543210)
  const countryDigits = selectedCountryCode.replace(/\D/g, '');
  let localDigits = trimmed.replace(/\D/g, '');
  if (localDigits.startsWith('0') && localDigits.length > 7) {
    localDigits = localDigits.replace(/^0+/, '');
  }

  const preset = COUNTRY_DIAL_OPTIONS.find((opt) => opt.code === selectedCountryCode);
  if (preset) {
    // Handle case where user pasted country code without leading + (e.g., 919876543210)
    if (
      localDigits.startsWith(countryDigits) &&
      localDigits.length >= countryDigits.length + preset.minDigits &&
      localDigits.length <= countryDigits.length + preset.maxDigits
    ) {
      localDigits = localDigits.slice(countryDigits.length);
    }

    if (localDigits.length < preset.minDigits || localDigits.length > preset.maxDigits) {
      const expected =
        preset.minDigits === preset.maxDigits
          ? `${preset.minDigits} digits`
          : `${preset.minDigits}–${preset.maxDigits} digits`;
      return {
        valid: false,
        e164: '',
        display: '',
        error: `Please enter a valid ${expected} phone number for ${preset.label}.`,
      };
    }

    if (selectedCountryCode === '+91' && !/^[6-9]/.test(localDigits)) {
      return {
        valid: false,
        e164: '',
        display: '',
        error: 'Indian mobile numbers must start with 6, 7, 8, or 9.',
      };
    }
  } else if (localDigits.length < 6 || localDigits.length > 14) {
    return {
      valid: false,
      e164: '',
      display: '',
      error: 'Please enter a valid phone number.',
    };
  }

  if (/^(\d)\1+$/.test(localDigits)) {
    return {
      valid: false,
      e164: '',
      display: '',
      error: 'Please enter a real mobile number capable of receiving SMS.',
    };
  }

  const e164 = `+${countryDigits}${localDigits}`;
  if (!E164_REGEX.test(e164)) {
    return {
      valid: false,
      e164: '',
      display: '',
      error: 'Please enter a valid mobile number with country code.',
    };
  }

  return {
    valid: true,
    e164,
    display: `${selectedCountryCode} ${localDigits}`,
  };
}

export function getFriendlyPhoneAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const message = err instanceof Error ? err.message : '';

  if (code === 'auth/invalid-phone-number') {
    return 'This phone number format is invalid. Check the country code and digits and try again.';
  }
  if (code === 'auth/missing-phone-number') {
    return 'Please enter your phone number first.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Phone OTP sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method → Phone). Enable it there or use Google Sign-In.';
  }
  if (code === 'auth/billing-not-enabled') {
    return 'SMS OTP sending requires the Blaze (pay-as-you-go) plan in Firebase Console for real numbers, or you can add test phone numbers under Authentication → Sign-in method → Phone.';
  }
  if (code === 'auth/quota-exceeded') {
    return 'SMS quota exceeded for this project. Please try again later or sign in with Google.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many OTP attempts from this device or number. Please wait a few minutes and try again.';
  }
  if (code === 'auth/captcha-check-failed') {
    return 'Security verification (reCAPTCHA) failed. Please refresh the prompt and try sending the OTP again.';
  }
  if (code === 'auth/app-not-authorized' || code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Phone OTP is not authorized on "${host}". Add this domain in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/invalid-verification-code') {
    return 'The OTP code you entered is incorrect. Please check the SMS and try again.';
  }
  if (code === 'auth/code-expired' || code === 'auth/session-expired') {
    return 'This OTP has expired. Click Resend OTP to receive a fresh 6-digit code.';
  }
  if (code === 'auth/missing-verification-code') {
    return 'Please enter the 6-digit OTP sent to your phone.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while sending OTP. Please check your internet connection and try again.';
  }
  if (message.includes('reCAPTCHA')) {
    return 'Could not complete reCAPTCHA verification. Please try again.';
  }
  if (code) {
    return `Could not complete phone verification (${code.replace('auth/', '')}). Please try again.`;
  }
  return 'Could not send or verify OTP right now. Please try again.';
}
