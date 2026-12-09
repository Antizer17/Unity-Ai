'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, Sparkles, AlertCircle, FileText, MessageSquareText, ListChecks, Link2, Upload, Info } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { UploadZone } from '@/components/lecture/upload-zone';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

const fieldClass =
  'w-full rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] text-[var(--text-primary)] placeholder-[var(--text-muted)] px-4 py-2.5 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40 focus:border-[var(--color-primary)]/50';

/** "lecture_03-backprop.mp4" -> "Lecture 03 backprop" */
function titleFromFilename(name: string) {
  const base = name.replace(/\.[^.]+$/, '').replace(/[_\-.]+/g, ' ').trim();
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/**
 * Link uploads (YouTube etc.) are off by default: YouTube blocks downloads from
 * cloud servers like Render's. Set NEXT_PUBLIC_ENABLE_LINK_UPLOADS=true to show them.
 */
const LINK_UPLOADS_ENABLED = process.env.NEXT_PUBLIC_ENABLE_LINK_UPLOADS === 'true';

function looksLikeUrl(value: string) {
  return /^https?:\/\/\S+\.\S+/.test(value.trim());
}

export default function UploadPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<'file' | 'link'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [progress, setProgress] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const submitting = progress !== undefined;
  const sourceReady = mode === 'file' ? !!file : looksLikeUrl(url);
  const canSubmit = sourceReady && title.trim().length > 0 && !submitting;

  const handleFileSelect = (f: File | null) => {
    setFile(f);
    if (f && !titleTouched) setTitle(titleFromFilename(f.name));
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setProgress(0);

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('description', description.trim());
    if (mode === 'file' && file) formData.append('file', file);
    else formData.append('url', url.trim());

    const res = await api.lectures.createWithProgress(formData, setProgress);
    if (res.success && res.data) {
      // The lecture page shows live processing status, so go straight there.
      router.push(`/lectures/${res.data.id}`);
    } else {
      setProgress(undefined);
      setError(res.error || 'Upload failed. Please try again.');
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Link
          href="/lectures"
          id="upload-back-btn"
          className="inline-flex items-center gap-1 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to my lectures
        </Link>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Add a lecture</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          {LINK_UPLOADS_ENABLED ? 'Upload a recording or paste a link. ' : 'Upload an audio or video recording. '}
          We&apos;ll turn it into notes, a searchable transcript, a tutor and a quiz.
        </p>
      </motion.div>

      <motion.form
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        onSubmit={handleSubmit}
        className="space-y-6"
      >
        {/* Step 1: source */}
        <div className="space-y-3">
          <p className="text-sm font-medium text-[var(--text-primary)]">1. Choose your recording</p>
          {LINK_UPLOADS_ENABLED && (
          <div role="tablist" className="flex bg-[var(--bg-secondary)] rounded-xl p-1 border border-[var(--border-color)]">
            {[
              { key: 'file' as const, label: 'Upload a file', icon: Upload },
              { key: 'link' as const, label: 'Paste a link', icon: Link2 },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={mode === t.key}
                disabled={submitting}
                onClick={() => {
                  setMode(t.key);
                  setError(null);
                }}
                className={cn(
                  'flex-1 inline-flex items-center justify-center gap-2 text-sm font-medium py-2 rounded-lg transition-all cursor-pointer',
                  mode === t.key
                    ? '[background-image:var(--gradient-primary)] text-slate-950 shadow'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                <t.icon className="h-4 w-4" />
                {t.label}
              </button>
            ))}
          </div>
          )}

          {mode === 'file' ? (
            <UploadZone onFileSelect={handleFileSelect} progress={progress} disabled={submitting} id="upload-zone" />
          ) : (
            <div className="space-y-2">
              <input
                id="upload-url"
                type="url"
                inputMode="url"
                placeholder="https://www.youtube.com/watch?v=…"
                value={url}
                disabled={submitting}
                onChange={(e) => setUrl(e.target.value)}
                className={fieldClass}
              />
              {url && !looksLikeUrl(url) && (
                <p className="text-xs text-amber-400 px-1">That doesn&apos;t look like a full link. It should start with https://</p>
              )}
              <p className="flex gap-1.5 text-xs text-[var(--text-muted)] px-1 leading-relaxed">
                <Info className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                YouTube sometimes blocks our server. If a link fails, download the video and use &quot;Upload a file&quot;
                instead.
              </p>
            </div>
          )}
        </div>

        {/* Step 2: details */}
        <div className="space-y-4">
          <p className="text-sm font-medium text-[var(--text-primary)]">2. Name it</p>
          <div className="space-y-1.5">
            <label htmlFor="upload-title" className="block text-xs font-medium text-[var(--text-secondary)]">
              Title
            </label>
            <input
              id="upload-title"
              value={title}
              maxLength={200}
              disabled={submitting}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleTouched(true);
              }}
              placeholder="e.g. Week 3: Backpropagation"
              className={fieldClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="upload-description" className="block text-xs font-medium text-[var(--text-secondary)]">
              Description <span className="text-[var(--text-muted)] font-normal">(optional)</span>
            </label>
            <textarea
              id="upload-description"
              rows={2}
              value={description}
              disabled={submitting}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Course, topic, anything that helps you find it later"
              className={cn(fieldClass, 'resize-none')}
            />
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-400 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-2">
          <Button
            id="upload-submit-btn"
            type="submit"
            size="lg"
            loading={submitting}
            disabled={!canSubmit}
            className="w-full"
            icon={<Sparkles className="h-4 w-4" />}
          >
            {submitting ? (mode === 'file' ? `Uploading… ${progress}%` : 'Sending link…') : 'Create study notes'}
          </Button>
          {!canSubmit && !submitting && (
            <p className="text-center text-xs text-[var(--text-muted)]">
              {!sourceReady
                ? mode === 'file'
                  ? 'Choose a file to continue'
                  : 'Paste a link to continue'
                : 'Add a title to continue'}
            </p>
          )}
        </div>
      </motion.form>

      {/* What happens next */}
      <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-5">
        <p className="text-sm font-medium text-[var(--text-primary)] mb-3">What happens next</p>
        <ul className="space-y-2.5 text-xs text-[var(--text-secondary)]">
          <li className="flex gap-2.5">
            <FileText className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
            We transcribe the audio and split it into topic notes with timestamps.
          </li>
          <li className="flex gap-2.5">
            <MessageSquareText className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
            You can then ask the AI tutor questions. It answers from your lecture.
          </li>
          <li className="flex gap-2.5">
            <ListChecks className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
            Generate a quiz to test yourself.
          </li>
        </ul>
        <p className="text-xs text-[var(--text-muted)] mt-4">
          Usually takes 1–3 minutes for a short lecture, longer for multi-hour recordings. You can leave the page while it
          works. Uploads on this demo are shared with other visitors and may be cleared, so don&apos;t upload anything private.
        </p>
      </div>
    </div>
  );
}
