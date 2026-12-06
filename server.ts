import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const DEFAULT_ADMIN_EMAIL = 'jaibroreddy@gmail.com';
const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

const firebaseConfig = loadFirebaseConfig();

// Lightweight in-memory rate limit per verified Firebase UID (10 emails / 15 min)
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQUESTS = 10;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(uid: string): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(uid) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(uid, timestamps);
    return true;
  }
  timestamps.push(now);
  rateBuckets.set(uid, timestamps);
  return false;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeaderValue(value: string, maxLen: number): string {
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string } | null> {
  const apiKey = firebaseConfig.apiKey;
  if (!apiKey || !idToken || idToken.length > 4096) return null;

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      users?: Array<{ localId?: string; email?: string; phoneNumber?: string }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || (!user?.email && !user?.phoneNumber)) return null;
    return { uid: user.localId, email: user.email ?? '' };
  } catch {
    return null;
  }
}

function resolveAdminRecipients(): string[] {
  const raw = (process.env.ADMIN_NOTIFICATION_EMAIL || DEFAULT_ADMIN_EMAIL)
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => EMAIL_REGEX.test(entry));
  return raw.length > 0 ? Array.from(new Set(raw)) : [DEFAULT_ADMIN_EMAIL];
}

interface EnrollmentEmailPayload {
  enrollmentId: string;
  studentName: string;
  guardianName: string;
  contactEmail: string;
  contactPhone: string;
  trackLabel: string;
  programTitle: string;
  gradeLevel: string;
  board: string;
  subjects: string[];
  preferredBatch: string;
  learningMode: string;
  notes: string;
}

function buildEmailContent(data: EnrollmentEmailPayload): {
  subject: string;
  text: string;
  html: string;
} {
  const safeStudent = sanitizeHeaderValue(data.studentName, 80);
  const safeProgram = sanitizeHeaderValue(data.programTitle, 120);
  const subject = `New Enrollment: ${safeStudent} — ${safeProgram}`;
  const subjectsLine = data.subjects.join(', ');
  const submittedAt = new Date().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const rows: Array<[string, string]> = [
    ['Student Name', data.studentName],
    ...(data.guardianName ? [['Parent / Guardian', data.guardianName] as [string, string]] : []),
    ['Contact Email', data.contactEmail],
    ['Phone Number', data.contactPhone],
    ['Category', data.trackLabel],
    ['Program', data.programTitle],
    ['Class / Level', data.gradeLevel],
    ...(data.board && data.board !== 'Not Applicable'
      ? [['School Board', data.board] as [string, string]]
      : []),
    ['Subjects / Modules', subjectsLine],
    ['Preferred Batch', data.preferredBatch],
    ['Learning Mode', data.learningMode],
    ...(data.notes ? [['Notes', data.notes] as [string, string]] : []),
    ...(data.enrollmentId ? [['Reference ID', data.enrollmentId] as [string, string]] : []),
    ['Submitted On', submittedAt],
  ];

  const text = [
    'Skill Blog Academy — New Student Enrollment Received',
    '',
    ...rows.map(([label, value]) => `${label}: ${value}`),
    '',
    'Open your Admin Control Console in Skill Blog Academy to review and approve this application.',
  ].join('\n');

  const htmlRows = rows
    .map(
      ([label, value]) =>
        `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;font-weight:600;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;vertical-align:top;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join('');

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        <div style="background:#0284c7;color:#ffffff;padding:20px 24px;">
          <p style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.9;">Skill Blog Academy</p>
          <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;">New Student Enrollment</h1>
        </div>
        <div style="padding:20px 24px;">
          <p style="margin:0 0 16px;font-size:14px;color:#334155;">
            A new student application has been submitted and saved to Firebase. Here are the enrollment details:
          </p>
          <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;">
            <tbody>${htmlRows}</tbody>
          </table>
          <p style="margin:18px 0 0;font-size:12px;color:#64748b;">
            Sign in to the Skill Blog Academy Admin Control Console to approve, waitlist, or schedule a demo class.
          </p>
        </div>
      </div>
    </div>
  `.trim();

  return { subject, text, html };
}

async function sendAdminEmail(
  recipients: string[],
  replyTo: string,
  content: { subject: string; text: string; html: string }
): Promise<{ sent: boolean; configured: boolean; provider?: 'smtp' | 'resend' }> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const smtpPort = Number(process.env.SMTP_PORT || 465);
  const smtpSecure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE.toLowerCase() === 'true'
    : smtpPort === 465;

  const safeReplyTo = EMAIL_REGEX.test(replyTo) ? sanitizeHeaderValue(replyTo, 160) : undefined;

  if (smtpUser && smtpPass) {
    const fromAddress =
      process.env.EMAIL_FROM?.trim() || `Skill Blog Academy <${smtpUser}>`;
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    await transporter.sendMail({
      from: fromAddress,
      to: recipients.join(', '),
      ...(safeReplyTo ? { replyTo: safeReplyTo } : {}),
      subject: content.subject,
      text: content.text,
      html: content.html,
    });
    return { sent: true, configured: true, provider: 'smtp' };
  }

  if (resendKey) {
    const fromAddress =
      process.env.EMAIL_FROM?.trim() || 'Skill Blog Academy <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: recipients,
        ...(safeReplyTo ? { reply_to: safeReplyTo } : {}),
        subject: content.subject,
        text: content.text,
        html: content.html,
      }),
    });
    if (!res.ok) {
      throw new Error(`Email provider responded with status ${res.status}`);
    }
    return { sent: true, configured: true, provider: 'resend' };
  }

  return { sent: false, configured: false };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.post('/api/enrollments/notify-admin', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const verifiedUser = await verifyFirebaseIdToken(token);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
      return;
    }

    if (isRateLimited(verifiedUser.uid)) {
      res.status(429).json({ error: 'Too many notification requests. Please try again later.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const studentName = sanitizeText(body.studentName, 80);
    const guardianName = sanitizeText(body.guardianName, 80);
    const contactPhone = sanitizeText(body.contactPhone, 24);
    const programTitle = sanitizeText(body.programTitle, 120);
    const gradeLevel = sanitizeText(body.gradeLevel, 40);
    const board = sanitizeText(body.board, 32);
    const preferredBatch = sanitizeText(body.preferredBatch, 48);
    const learningMode = sanitizeText(body.learningMode, 40);
    const notes = sanitizeText(body.notes, 400);
    const enrollmentId = sanitizeText(body.enrollmentId, 128).replace(/[^a-zA-Z0-9_-]/g, '');
    const trackType = body.trackType === 'school_tuition' ? 'school_tuition' : 'software_training';
    const rawSubjects = Array.isArray(body.subjects) ? body.subjects : [];
    const subjects = rawSubjects
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 6);

    if (studentName.length < 2 || programTitle.length < 2 || contactPhone.length < 7) {
      res.status(400).json({ error: 'Invalid enrollment notification payload.' });
      return;
    }

    const emailContent = buildEmailContent({
      enrollmentId,
      studentName,
      guardianName,
      // Use the server-verified Firebase account email (or phone-OTP label when email is absent)
      contactEmail: verifiedUser.email || 'Phone OTP verified (no email)',
      contactPhone,
      trackLabel:
        trackType === 'school_tuition' ? 'School Coaching (Classes 1–10)' : 'Software Training',
      programTitle,
      gradeLevel: gradeLevel || 'Not specified',
      board: board || 'Not Applicable',
      subjects: subjects.length > 0 ? subjects : ['General'],
      preferredBatch: preferredBatch || 'Not specified',
      learningMode: learningMode || 'Not specified',
      notes,
    });

    try {
      const recipients = resolveAdminRecipients();
      const result = await sendAdminEmail(recipients, verifiedUser.email, emailContent);
      res.status(200).json(result);
    } catch (error) {
      console.error(
        '[notify-admin] Failed to send admin enrollment email:',
        error instanceof Error ? error.message : 'Unknown error'
      );
      res.status(502).json({ sent: false, configured: true, error: 'Email delivery failed.' });
    }
  });

  if (IS_PRODUCTION) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Skill Blog Academy server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
