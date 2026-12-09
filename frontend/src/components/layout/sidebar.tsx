'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import type { Lecture } from '@/types';

const statusDot: Record<string, string> = {
  READY: 'bg-emerald-500',
  PROCESSING: 'bg-amber-400 animate-pulse',
  FAILED: 'bg-red-500',
};

/** Left rail on desktop: quick "add" button plus the real lecture list with status dots. */
export function Sidebar() {
  const pathname = usePathname();
  const [lectures, setLectures] = useState<Lecture[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.lectures.getAll().then((res) => {
      if (!cancelled) setLectures(res.success ? res.items : []);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return (
    <aside
      id="sidebar"
      className="hidden md:flex flex-col h-[calc(100vh-5rem)] sticky top-20 w-[260px] border-r border-[var(--border-color)] bg-[var(--bg-secondary)] shrink-0"
    >
      <div className="p-3">
        <Link
          href="/lectures/upload"
          className="flex items-center justify-center gap-2 w-full h-10 rounded-xl text-sm font-semibold text-slate-950 [background-image:var(--gradient-primary)] hover:brightness-105 transition"
        >
          <Plus className="h-4 w-4" />
          Add a lecture
        </Link>
      </div>


      <div className="flex-1 overflow-y-auto custom-scrollbar px-3 mt-3 pb-4">
        <h3 className="px-2 text-xs font-semibold text-[var(--text-muted)] mb-2 uppercase tracking-wider">Your lectures</h3>
        {lectures === null ? (
          <div className="space-y-2 px-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-4 rounded bg-[var(--color-surface)] animate-pulse" />
            ))}
          </div>
        ) : lectures.length === 0 ? (
          <p className="px-2 text-xs text-[var(--text-muted)]">No lectures yet. Add one to get started.</p>
        ) : (
          <div className="space-y-0.5">
            {lectures.slice(0, 12).map((lec) => {
              const href = `/lectures/${lec.id}`;
              return (
                <Link
                  key={lec.id}
                  href={href}
                  title={lec.title}
                  className={cn(
                    'flex items-center gap-2 px-2 py-2 rounded-lg text-sm transition-colors',
                    pathname === href
                      ? 'bg-[var(--color-surface)] text-[var(--text-primary)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--color-surface)]'
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full shrink-0', statusDot[lec.status] ?? 'bg-slate-500')} />
                  <span className="truncate">{lec.title}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;
