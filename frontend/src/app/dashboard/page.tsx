'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpen, PlayCircle, Upload } from 'lucide-react';
import { LectureCard } from '@/components/lecture/lecture-card';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { Lecture } from '@/types';

const examples = [
  'Explain backpropagation simply',
  'Difference between a stack and a queue?',
  'Give me 3 practice questions on recursion',
];

export default function DashboardPage() {
  const router = useRouter();
  const [question, setQuestion] = useState('');
  const [lectures, setLectures] = useState<Lecture[] | null>(null);

  useEffect(() => {
    api.lectures.getAll().then((res) => setLectures(res.success ? res.items : []));
  }, []);

  const ask = (q: string) => {
    const text = q.trim();
    if (text) router.push(`/chat?q=${encodeURIComponent(text)}`);
  };

  const demo = lectures?.find((l) => l.id === 'lec-001' && l.status === 'READY');

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Greeting + ask box */}
      <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center">
        <h1 className="text-3xl md:text-4xl font-bold text-[var(--text-primary)] tracking-tight">
          What do you want to study today?
        </h1>
        <p className="text-[var(--text-secondary)] mt-2">
          Add a lecture to get notes, a tutor and a quiz, or just ask a question.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="mt-6 max-w-2xl mx-auto flex items-center gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3 py-2 shadow-sm focus-within:ring-2 focus-within:ring-[var(--color-primary)]/40"
        >
          <input
            id="dashboard-ask"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask the AI tutor anything…"
            aria-label="Ask the AI tutor"
            className="flex-1 bg-transparent px-2 py-2 text-base text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!question.trim()}
            aria-label="Ask"
            className={cn(
              'p-2.5 rounded-xl transition-all',
              question.trim()
                ? '[background-image:var(--gradient-primary)] text-slate-950 cursor-pointer hover:brightness-105'
                : 'bg-[var(--color-surface)] text-[var(--text-muted)] cursor-not-allowed'
            )}
          >
            <ArrowRight className="h-5 w-5" />
          </button>
        </form>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {examples.map((ex) => (
            <button
              key={ex}
              onClick={() => ask(ex)}
              className="text-xs px-3 py-1.5 rounded-full border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--color-primary)]/50 transition-colors cursor-pointer"
            >
              {ex}
            </button>
          ))}
        </div>
      </motion.section>

      {/* Main actions */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="grid grid-cols-1 sm:grid-cols-2 gap-4"
      >
        <Link
          href="/lectures/upload"
          id="dashboard-add-lecture"
          className="group rounded-2xl p-5 border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/10 hover:bg-[var(--color-primary)]/15 transition-colors"
        >
          <Upload className="h-6 w-6 text-[var(--color-primary)]" />
          <h2 className="mt-3 font-semibold text-[var(--text-primary)]">Add a lecture</h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Upload a recording or paste a YouTube link. Ready in a few minutes.
          </p>
          <span className="inline-flex items-center gap-1 mt-3 text-sm font-medium text-[var(--color-primary)]">
            Start <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </Link>

        <Link
          href={demo ? `/lectures/${demo.id}` : '/lectures'}
          id="dashboard-try-demo"
          className="group rounded-2xl p-5 border border-[var(--border-color)] bg-[var(--bg-secondary)] hover:border-[var(--border-color-hover)] transition-colors"
        >
          <PlayCircle className="h-6 w-6 text-[var(--color-accent)]" />
          <h2 className="mt-3 font-semibold text-[var(--text-primary)]">Try the demo lecture</h2>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            See notes, tutor chat and a quiz on an already-processed neural networks lecture.
          </p>
          <span className="inline-flex items-center gap-1 mt-3 text-sm font-medium text-[var(--color-accent)]">
            Open demo <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
          </span>
        </Link>
      </motion.section>

      {/* Recent lectures */}
      <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">Recent lectures</h2>
          <Link href="/lectures" className="text-sm text-[var(--color-primary)] hover:underline underline-offset-2">
            View all
          </Link>
        </div>
        {lectures === null ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-56 rounded-2xl bg-[var(--bg-secondary)] animate-pulse" />
            ))}
          </div>
        ) : lectures.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-color)] p-8 text-center">
            <BookOpen className="h-8 w-8 text-[var(--text-muted)] mx-auto mb-2" />
            <p className="text-sm text-[var(--text-secondary)]">No lectures yet. Add your first one above.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {lectures.slice(0, 3).map((lec, i) => (
              <LectureCard key={lec.id} lecture={lec} index={i} />
            ))}
          </div>
        )}
      </motion.section>
    </div>
  );
}
