import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Cloud, Copy, ExternalLink, RefreshCw, X } from 'lucide-react';
import schemaSql from '../../../../supabase/schema.sql?raw';
import { refreshTransport, type SyncTransport } from '../../api/client';

interface CloudSyncModalProps {
  transport: SyncTransport;
  onClose: () => void;
  onConnected: (nextTransport: SyncTransport) => void;
}

export function CloudSyncModal({ transport, onClose, onConnected }: CloudSyncModalProps) {
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(schemaSql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setStatusMsg('Could not copy automatically — please copy supabase/schema.sql manually.');
    }
  };

  const handleVerify = async () => {
    setChecking(true);
    setStatusMsg(null);
    try {
      const next = await refreshTransport();
      if (next !== 'browser') {
        onConnected(next);
        setStatusMsg('Connected! Multi-device cloud sync is now active.');
      } else {
        setStatusMsg('Tables not found yet — paste & Run the SQL in Supabase SQL Editor first.');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-lg"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 12 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl border border-amber-300/25 bg-[#0b1022] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-amber-100">
                Multi-Device Cloud Sync Setup
              </h2>
              <p className="text-xs text-slate-400">
                {transport === 'browser'
                  ? 'Currently saving only on this device. Complete these 2 quick steps so all devices see every upload.'
                  : 'Cloud sync is active across all devices!'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="mt-5 space-y-3 text-xs text-slate-200">
          <li className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-amber-200">1. Copy the Database & Storage SQL</span>
              <button
                type="button"
                onClick={handleCopySql}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#090b14] transition hover:bg-amber-300"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied!' : 'Copy SQL'}</span>
              </button>
            </div>
          </li>

          <li className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-amber-200">2. Paste & click Run in Supabase SQL Editor</span>
              <a
                href="https://supabase.com/dashboard/project/mifesxmhosybydcqoibi/sql/new"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
              >
                <span>Open SQL Editor</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </li>
        </ol>

        {statusMsg && (
          <p className="mt-4 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-amber-100">
            {statusMsg}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleVerify}
            disabled={checking}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-[#06110c] transition hover:bg-emerald-300 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking...' : 'Verify Sync Now'}</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
