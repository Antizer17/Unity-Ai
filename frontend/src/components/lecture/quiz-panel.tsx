'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, RefreshCw, Sparkles, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { cn, formatTimestamp } from '@/lib/utils';
import type { Quiz } from '@/types';

export interface QuizPanelProps {
  lectureId: string;
  ready: boolean;
  onTimestampClick?: (seconds: number) => void;
  id?: string;
}

/**
 * Self-check quiz generated from the lecture. Each answer reveals an
 * explanation and a timestamp that jumps the player to where it was taught.
 */
export function QuizPanel({ lectureId, ready, onTimestampClick, id = 'quiz-panel' }: QuizPanelProps) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    api.quiz.get(lectureId).then((res) => {
      if (cancelled) return;
      if (res.success && res.data) setQuiz(res.data);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [lectureId, ready]);

  const generate = async () => {
    setGenerating(true);
    setError(null);
    const res = await api.quiz.generate(lectureId, 5);
    if (res.success && res.data) {
      setQuiz(res.data);
      setAnswers({});
    } else {
      setError(res.error || 'Could not generate a quiz. Please try again.');
    }
    setGenerating(false);
  };

  if (!ready) {
    return (
      <div id={id} className="flex flex-col items-center justify-center h-full p-6 text-center gap-3">
        <Spinner className="h-6 w-6 text-indigo-400" />
        <p className="text-xs text-[var(--text-muted)] max-w-[250px]">
          The quiz becomes available once the lecture has finished processing.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div id={id} className="flex items-center justify-center h-full">
        <Spinner className="h-6 w-6 text-indigo-400" />
      </div>
    );
  }

  if (!quiz) {
    return (
      <div id={id} className="flex flex-col items-center justify-center h-full p-6 text-center gap-3">
        <Sparkles className="h-8 w-8 text-[var(--color-primary)]" />
        <h4 className="text-sm font-medium text-[var(--text-primary)]">Test yourself</h4>
        <p className="text-xs text-[var(--text-muted)] max-w-[280px]">
          Generate a 5-question quiz from this lecture. Every answer links back to the moment it was explained.
        </p>
        <Button size="sm" loading={generating} onClick={generate} id={`${id}-generate-btn`} className="mt-2 text-xs">
          Generate quiz
        </Button>
        {error && <p className="text-xs text-red-400 max-w-[300px]">{error}</p>}
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const score = quiz.questions.filter((q) => answers[q.id] === q.answerIndex).length;
  const finished = answeredCount === quiz.questions.length;

  return (
    <div id={id} className="flex flex-col h-full">
      <div className="flex items-center justify-between p-4 border-b border-[var(--border-color)]">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          Quiz{' '}
          <span className="font-normal text-[var(--text-muted)]">
            · {score}/{quiz.questions.length} correct{!finished && ` · ${answeredCount} answered`}
          </span>
        </h3>
        <Button
          variant="ghost"
          size="sm"
          loading={generating}
          icon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={generate}
          id={`${id}-regenerate-btn`}
        >
          New quiz
        </Button>
      </div>

      {error && <p className="px-4 pt-3 text-xs text-red-400">{error}</p>}

      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
        {quiz.questions.map((q, qi) => {
          const chosen = answers[q.id];
          const answered = chosen !== undefined;
          return (
            <motion.div
              key={q.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: qi * 0.05 }}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4"
            >
              <p className="text-sm font-medium text-[var(--text-primary)] mb-3">
                {qi + 1}. {q.question}
              </p>
              <div className="space-y-2">
                {q.options.map((opt, oi) => {
                  const isCorrect = oi === q.answerIndex;
                  const isChosen = oi === chosen;
                  return (
                    <button
                      key={oi}
                      disabled={answered}
                      onClick={() => setAnswers((a) => ({ ...a, [q.id]: oi }))}
                      className={cn(
                        'w-full flex items-center gap-2 text-left text-xs rounded-lg border px-3 py-2 transition-colors',
                        !answered && 'cursor-pointer border-[var(--border-color)] hover:border-[var(--color-primary)]/60 hover:bg-[var(--color-surface)]',
                        answered && isCorrect && 'border-emerald-500/60 bg-emerald-500/10',
                        answered && isChosen && !isCorrect && 'border-red-500/60 bg-red-500/10',
                        answered && !isChosen && !isCorrect && 'border-[var(--border-color)] opacity-60'
                      )}
                    >
                      {answered && isCorrect && <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />}
                      {answered && isChosen && !isCorrect && <XCircle className="h-4 w-4 text-red-500 shrink-0" />}
                      <span className="text-[var(--text-secondary)]">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {answered && (
                <div className="mt-3 flex flex-wrap items-start gap-2">
                  {q.explanation && (
                    <p className="flex-1 min-w-[200px] text-xs text-[var(--text-muted)] leading-relaxed">{q.explanation}</p>
                  )}
                  {q.timestamp != null && (
                    <button
                      onClick={() => onTimestampClick?.(q.timestamp as number)}
                      className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--color-accent)]/15 text-[var(--color-accent)] border border-[var(--color-accent)]/30 hover:bg-[var(--color-accent)]/25 transition-all cursor-pointer shrink-0"
                      title="Watch the part of the lecture that explains this"
                    >
                      <Clock className="h-3 w-3" />
                      Rewatch {formatTimestamp(q.timestamp)}
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}

        {finished && (
          <div className="rounded-xl border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/10 p-4 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              You scored {score} / {quiz.questions.length}
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              {score === quiz.questions.length
                ? 'Perfect — you know this lecture.'
                : 'Use the Rewatch buttons to review what you missed, then try a new quiz.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default QuizPanel;
