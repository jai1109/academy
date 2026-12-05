import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowRightLeft,
  Crown,
  Mail,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db, logFirestoreError, OperationType } from '../firebase';
import { ADMIN_EMAIL_REGEX, BOOTSTRAPPED_ADMIN_EMAIL } from '../data/catalog';
import type { AdminConfig, AdminEmailRecord } from '../types/academy';

interface AdminAccessPanelProps {
  onNotify: (message: string) => void;
  onAccessTransferredOut: () => void;
}

export function AdminAccessPanel({
  onNotify,
  onAccessTransferredOut,
}: AdminAccessPanelProps) {
  const { user, authReady, isAdmin, refreshAdminStatus } = useAuth();
  const [primaryEmail, setPrimaryEmail] = useState(BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase());
  const [configMeta, setConfigMeta] = useState<AdminConfig | null>(null);
  const [coAdmins, setCoAdmins] = useState<AdminEmailRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add co-admin state
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminLabel, setNewAdminLabel] = useState('');
  const [adding, setAdding] = useState(false);
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  // Transfer primary admin state
  const [transferEmail, setTransferEmail] = useState('');
  const [keepSelfAsCoAdmin, setKeepSelfAsCoAdmin] = useState(false);
  const [confirmTransferOpen, setConfirmTransferOpen] = useState(false);
  const [transferring, setTransferring] = useState(false);

  const uid = user?.uid;
  const currentUserEmail = user?.email?.trim().toLowerCase() ?? '';

  useEffect(() => {
    if (!authReady || !uid || !isAdmin) return;
    const unsubConfig = onSnapshot(
      doc(db, 'settings', 'admin_config'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as AdminConfig;
          setConfigMeta(data);
          setPrimaryEmail(data.primaryAdminEmail.toLowerCase());
        } else {
          setConfigMeta(null);
          setPrimaryEmail(BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase());
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, 'settings/admin_config');
      }
    );

    const unsubList = onSnapshot(
      query(collection(db, 'admin_emails'), limit(50)),
      (snap) => {
        const rows: AdminEmailRecord[] = snap.docs.map((d) => d.data() as AdminEmailRecord);
        rows.sort((a, b) => a.email.localeCompare(b.email));
        setCoAdmins(rows);
        setLoading(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'admin_emails');
        setError('Unable to load administrator access list.');
        setLoading(false);
      }
    );

    return () => {
      unsubConfig();
      unsubList();
    };
  }, [authReady, uid, isAdmin]);

  const handleAddCoAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!user || !currentUserEmail) return;

    const normalized = newAdminEmail.trim().toLowerCase().slice(0, 160);
    const cleanLabel = newAdminLabel.trim().slice(0, 80);

    if (!ADMIN_EMAIL_REGEX.test(normalized)) {
      setError('Please enter a valid Gmail or email address.');
      return;
    }
    if (normalized === primaryEmail) {
      setError('This email is already the Primary Administrator.');
      return;
    }
    if (coAdmins.some((a) => a.email === normalized)) {
      setError('This email already has administrator access.');
      return;
    }

    setAdding(true);
    try {
      await setDoc(doc(db, 'admin_emails', normalized), {
        email: normalized,
        label: cleanLabel,
        addedByUid: user.uid,
        addedByEmail: currentUserEmail,
        createdAt: serverTimestamp(),
      });
      setNewAdminEmail('');
      setNewAdminLabel('');
      onNotify(`Admin access granted to ${normalized}.`);
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, `admin_emails/${normalized}`);
      setError('Could not add administrator email. Please check permissions and retry.');
    } finally {
      setAdding(false);
    }
  };

  const handleRemoveCoAdmin = async (emailToRemove: string) => {
    setBusyEmail(emailToRemove);
    setError(null);
    try {
      await deleteDoc(doc(db, 'admin_emails', emailToRemove));
      setConfirmRemoveEmail(null);
      if (emailToRemove === currentUserEmail && primaryEmail !== currentUserEmail) {
        await refreshAdminStatus();
        onNotify('Your administrator access has been removed.');
        onAccessTransferredOut();
      } else {
        onNotify(`Removed admin access for ${emailToRemove}.`);
      }
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `admin_emails/${emailToRemove}`);
      setError('Could not remove administrator email.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleStartTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = transferEmail.trim().toLowerCase().slice(0, 160);
    if (!ADMIN_EMAIL_REGEX.test(normalized)) {
      setError('Please enter a valid Gmail or email address to transfer admin controls to.');
      return;
    }
    if (normalized === primaryEmail) {
      setError('That email is already the Primary Administrator.');
      return;
    }
    setConfirmTransferOpen(true);
  };

  const handleConfirmTransfer = async () => {
    if (!user || !currentUserEmail) return;
    const normalized = transferEmail.trim().toLowerCase().slice(0, 160);
    if (!ADMIN_EMAIL_REGEX.test(normalized)) {
      setConfirmTransferOpen(false);
      setError('Please enter a valid email address.');
      return;
    }

    setTransferring(true);
    setError(null);
    try {
      const batch = writeBatch(db);

      // Update singleton primary admin email
      batch.set(doc(db, 'settings', 'admin_config'), {
        primaryAdminEmail: normalized,
        updatedByUid: user.uid,
        updatedByEmail: currentUserEmail,
        updatedAt: serverTimestamp(),
      });

      // Optionally keep the current admin as a co-admin; otherwise remove duplicate entry if present
      if (keepSelfAsCoAdmin && currentUserEmail !== normalized) {
        batch.set(doc(db, 'admin_emails', currentUserEmail), {
          email: currentUserEmail,
          label: 'Previous Primary Admin',
          addedByUid: user.uid,
          addedByEmail: currentUserEmail,
          createdAt: serverTimestamp(),
        });
      } else if (
        !keepSelfAsCoAdmin &&
        currentUserEmail !== normalized &&
        coAdmins.some((a) => a.email === currentUserEmail)
      ) {
        batch.delete(doc(db, 'admin_emails', currentUserEmail));
      }

      await batch.commit();
      setConfirmTransferOpen(false);
      setTransferEmail('');

      if (!keepSelfAsCoAdmin && currentUserEmail !== normalized) {
        await refreshAdminStatus();
        onNotify(`Primary admin controls transferred to ${normalized}.`);
        onAccessTransferredOut();
      } else {
        onNotify(`Primary admin transferred to ${normalized}. You remain a co-admin.`);
      }
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, 'settings/admin_config');
      setError('Could not transfer primary admin controls. Please try again.');
    } finally {
      setTransferring(false);
    }
  };

  return (
    <section className="space-y-6">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary Admin Banner */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
              Primary Administrator
            </p>
            <p className="font-[family-name:var(--font-mono)] text-sm sm:text-base font-semibold text-slate-900 mt-0.5">
              {primaryEmail}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {configMeta
                ? `Last updated by ${configMeta.updatedByEmail}`
                : 'Default owner account · Full access to admissions, demos, assessments, and roles.'}
            </p>
          </div>
        </div>
        {currentUserEmail === primaryEmail && (
          <span className="inline-flex items-center gap-1.5 self-start sm:self-center text-xs font-semibold text-indigo-700">
            <ShieldCheck className="w-4 h-4" />
            Your active account
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Transfer Primary Admin Controls */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700 shrink-0">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Transfer Admin Controls
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Hand over Primary Administrator ownership to another Gmail account. They can sign in
                immediately via <strong>Admin Login</strong> using Google.
              </p>
            </div>
          </div>

          <form onSubmit={handleStartTransfer} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <label
                htmlFor="transfer-admin-email"
                className="block text-xs font-medium text-slate-700"
              >
                New Primary Admin Gmail *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="transfer-admin-email"
                  type="email"
                  required
                  maxLength={160}
                  value={transferEmail}
                  onChange={(e) => {
                    setTransferEmail(e.target.value);
                    setConfirmTransferOpen(false);
                  }}
                  placeholder="newadmin@gmail.com"
                  className="w-full rounded-lg border border-slate-300 bg-white pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={keepSelfAsCoAdmin}
                onChange={(e) => setKeepSelfAsCoAdmin(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                Keep <strong className="font-medium">{currentUserEmail}</strong> as a co-admin after
                transfer
              </span>
            </label>

            {confirmTransferOpen ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-3 text-xs text-amber-950">
                <p className="leading-relaxed">
                  Transfer Primary Admin to{' '}
                  <strong className="font-[family-name:var(--font-mono)]">
                    {transferEmail.trim().toLowerCase()}
                  </strong>
                  ?{' '}
                  {keepSelfAsCoAdmin
                    ? 'You will keep access as a co-admin.'
                    : 'Your current account will immediately lose admin console access.'}
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={transferring}
                    onClick={() => setConfirmTransferOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-slate-700 font-medium hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={transferring}
                    onClick={() => void handleConfirmTransfer()}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
                  >
                    {transferring ? 'Transferring…' : 'Confirm Transfer'}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-colors"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Change Primary Admin
              </button>
            )}
          </form>
        </div>

        {/* Card 2: Add Additional Co-Administrator */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-sky-100 text-sky-700 shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Add Co-Administrator</h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Share full admin console access with another teacher or manager while keeping your
                own account as Primary Admin.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddCoAdmin} className="space-y-3.5 pt-1">
            <div className="space-y-1.5">
              <label htmlFor="coadmin-email" className="block text-xs font-medium text-slate-700">
                Gmail / Email Address *
              </label>
              <input
                id="coadmin-email"
                type="email"
                required
                maxLength={160}
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="coordinator@gmail.com"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="coadmin-label" className="block text-xs font-medium text-slate-700">
                Name or Role (optional)
              </label>
              <input
                id="coadmin-label"
                type="text"
                maxLength={80}
                value={newAdminLabel}
                onChange={(e) => setNewAdminLabel(e.target.value)}
                placeholder="e.g. Admissions Lead"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={adding}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs sm:text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {adding ? 'Adding…' : 'Grant Admin Access'}
            </button>
          </form>
        </div>
      </div>

      {/* Co-Administrators List */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Authorized Co-Administrators ({coAdmins.length})
          </h3>
          <span className="text-xs text-slate-400">Can manage enrollments, demos &amp; grades</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading admin accounts…</div>
        ) : coAdmins.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No additional co-administrators added yet. Only the Primary Administrator has access.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-5">Email</th>
                <th className="py-3 px-5">Name / Role</th>
                <th className="py-3 px-5">Added By</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {coAdmins.map((adminRow) => (
                <tr key={adminRow.email} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-5 font-[family-name:var(--font-mono)] text-xs text-slate-900 font-medium">
                    {adminRow.email}
                    {adminRow.email === currentUserEmail && (
                      <span className="ml-2 font-sans text-indigo-600">(you)</span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-xs text-slate-700">
                    {adminRow.label || '—'}
                  </td>
                  <td className="py-3.5 px-5 text-xs text-slate-500">{adminRow.addedByEmail}</td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    {confirmRemoveEmail === adminRow.email ? (
                      <div className="inline-flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveEmail(null)}
                          className="text-slate-500 hover:text-slate-900"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          disabled={busyEmail === adminRow.email}
                          onClick={() => void handleRemoveCoAdmin(adminRow.email)}
                          className="text-rose-600 font-semibold hover:text-rose-800 disabled:opacity-50"
                        >
                          {busyEmail === adminRow.email ? 'Removing…' : 'Revoke'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveEmail(adminRow.email)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
