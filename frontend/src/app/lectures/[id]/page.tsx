'use client';

import React, { useState, useRef, useEffect, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  BookOpenText,
  MessageSquareText,
  FileText,
  AlertCircle,
  Clock,
  Sparkles,
  ListChecks,
  Trash2,
  CheckCircle2,
  Loader2
} from 'lucide-react';
import { VideoPlayer, type VideoPlayerHandle } from '@/components/lecture/video-player';
import { NotesPanel } from '@/components/lecture/notes-panel';
import { ChatPanel } from '@/components/lecture/chat-panel';
import { TranscriptPanel } from '@/components/lecture/transcript-panel';
import { QuizPanel } from '@/components/lecture/quiz-panel';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { Button } from '@/components/ui/button';
import { cn, formatDuration } from '@/lib/utils';
import { api, getBackendBaseUrl } from '@/lib/api';
import type { Lecture, Transcript, Note, ChatMessage } from '@/types';

type TabKey = 'notes' | 'chat' | 'quiz' | 'transcript';

const tabs: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: 'notes', label: 'Notes', icon: BookOpenText },
  { key: 'chat', label: 'Chat', icon: MessageSquareText },
  { key: 'quiz', label: 'Quiz', icon: ListChecks },
  { key: 'transcript', label: 'Transcript', icon: FileText },
];

const statusLabel: Record<string, string> = {
  READY: 'Ready',
  PROCESSING: 'Processing…',
  FAILED: 'Failed',
};

/** Turn raw backend errors into something a student can act on. */
function friendlyError(raw?: string): { title: string; hint: string } {
  const e = (raw || '').toLowerCase();
  if (e.includes('api_key') || e.includes('not configured'))
    return { title: "The AI service isn't set up on the server", hint: "The site owner needs to add a Groq API key. Retrying won't help until then." };
  if (e.includes('sign in to confirm') || e.includes('bot') || e.includes('yt-dlp') || e.includes('youtube'))
    return { title: 'YouTube blocked the download', hint: 'Download the video yourself and add it with "Upload a file" instead.' };
  if (e.includes('rate limit') || e.includes('429') || e.includes('quota'))
    return { title: 'The AI service is busy', hint: 'The free usage limit was reached. Wait a few minutes, then press Retry.' };
  if (e.includes('no longer on the server') || e.includes('not found'))
    return { title: 'The original file is gone', hint: 'Delete this lecture and upload the file again.' };
  return { title: 'Something went wrong while processing', hint: 'Press Retry. If it keeps failing, try a shorter or different file.' };
}

function ProcessingState({ createdAt }: { createdAt?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const started = createdAt ? new Date(createdAt).getTime() : now;
  const elapsed = Math.max(0, Math.floor((now - started) / 1000));
  // The backend reports one PROCESSING status; show the likely step from elapsed time.
  const steps = ['Getting the audio', 'Transcribing speech', 'Writing study notes', 'Preparing the tutor'];
  const active = elapsed < 15 ? 0 : elapsed < 45 ? 1 : elapsed < 90 ? 2 : 3;
  return (
    <div className="flex flex-col items-center justify-center h-full p-6 text-center gap-4">
      <Sparkles className="h-8 w-8 text-[var(--color-primary)] animate-pulse" />
      <div>
        <h4 className="text-sm font-semibold text-[var(--text-primary)]">Working on your lecture</h4>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')} elapsed · usually 1–3 min
        </p>
      </div>
      <ul className="text-left space-y-2">
        {steps.map((step, i) => (
          <li key={step} className="flex items-center gap-2 text-xs">
            {i < active ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            ) : i === active ? (
              <Loader2 className="h-4 w-4 text-[var(--color-primary)] animate-spin" />
            ) : (
              <span className="h-4 w-4 rounded-full border border-[var(--border-color)]" />
            )}
            <span className={i <= active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}>{step}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-[var(--text-muted)] max-w-[260px]">
        You can leave this page. Everything appears here automatically when it&apos;s done.
      </p>
    </div>
  );
}

export default function LectureDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const playerRef = useRef<VideoPlayerHandle>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('notes');
  const [currentTime, setCurrentTime] = useState(0);
  
  const [lecture, setLecture] = useState<Lecture | null>(null);
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [notes, setNotes] = useState<Note | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [retrying, setRetrying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();

  const handleDelete = async () => {
    if (!window.confirm('Delete this lecture and its notes, transcript and quiz? This cannot be undone.')) return;
    setDeleting(true);
    const res = await api.lectures.delete(id);
    if (res.success) {
      router.push('/lectures');
    } else {
      setDeleting(false);
      setError(res.error || 'Could not delete the lecture.');
    }
  };

  const handleRetryProcessing = async () => {
    try {
      setRetrying(true);
      setError(null);
      const res = await api.lectures.retry(id);
      if (res.success && res.data) {
        setLecture(res.data);
      }
    } catch (err: any) {
      setError(err.message || 'Retry failed');
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    let intervalId: any;

    async function fetchLectureData() {
      try {
        const res = await api.lectures.getById(id);
        if (res.success && res.data) {
          setLecture(res.data);
          
          if (res.data.status === 'READY') {
            // Lecture is ready, fetch transcript and notes
            const [transRes, notesRes] = await Promise.all([
              api.transcripts.getByLectureId(id),
              api.notes.getByLectureId(id),
            ]);

            if (transRes.success && transRes.data) {
              setTranscript(transRes.data);
            }
            if (notesRes.success && notesRes.data) {
              setNotes(notesRes.data);
            }

            setError(null);
            clearInterval(intervalId);
            setLoading(false);
          } else if (res.data.status === 'FAILED') {
            setError(res.data.error || 'Lecture processing failed.');
            clearInterval(intervalId);
            setLoading(false);
          } else {
            // Keep polling while status is UPLOADING, PROCESSING, etc.
            setLoading(false);
          }
        } else {
          setError(res.error || 'Lecture not found');
          setLoading(false);
          clearInterval(intervalId);
        }
      } catch (err: any) {
        setError(err.message || 'An error occurred loading the lecture.');
        setLoading(false);
        clearInterval(intervalId);
      }
    }

    fetchLectureData();
    // Poll every 5 seconds to check status
    intervalId = setInterval(fetchLectureData, 5000);

    return () => clearInterval(intervalId);
  }, [id]);

  const handleTimestampClick = (seconds: number) => {
    playerRef.current?.seekTo(seconds);
    playerRef.current?.play();
    setCurrentTime(seconds);
  };

  const handleRegenerateNotes = async () => {
    // Optimistic UI update: hide notes, show processing status
    setNotes(null);
    setLecture((prev) => prev ? { ...prev, status: 'PROCESSING' } : null);

    try {
      const res = await api.notes.regenerate(id);
      if (res.success && res.data) {
        setNotes(res.data);
        setLecture((prev) => prev ? { ...prev, status: 'READY' } : null);
      } else {
        setLecture((prev) => prev ? { ...prev, status: 'FAILED' } : null);
      }
    } catch (e) {
      console.error("Failed to regenerate notes", e);
      setLecture((prev) => prev ? { ...prev, status: 'FAILED' } : null);
    }
  };

  const handleSendMessage = async (content: string) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content,
      createdAt: new Date().toISOString(),
    };
    setChatMessages((prev) => [...prev, userMsg]);

    try {
      // Call the real RAG-powered chat API
      const res = await api.chat.sendMessage(id, content);
      
      if (res.success && res.data) {
        const { answer, timestamps } = res.data;
        
        // Build citations from the RAG timestamps
        const citations = timestamps?.map((ts: { start: number; end: number; formatted: string }, idx: number) => ({
          segmentId: `rag-${idx}`,
          text: `Referenced at ${ts.formatted}`,
          startTime: ts.start,
          endTime: ts.end,
        }));

        const assistantMsg: ChatMessage = {
          id: `msg-${Date.now()}-reply`,
          role: 'assistant',
          content: answer,
          citations: citations?.length ? citations : undefined,
          createdAt: new Date().toISOString(),
        };
        setChatMessages((prev) => [...prev, assistantMsg]);
      } else {
        // Fallback if API returns an error
        const errorMsg: ChatMessage = {
          id: `msg-${Date.now()}-error`,
          role: 'assistant',
          content: res.error || "I'm having trouble connecting to the AI service. Please try again.",
          createdAt: new Date().toISOString(),
        };
        setChatMessages((prev) => [...prev, errorMsg]);
      }
    } catch {
      // Network error fallback — use local transcript matching
      let matchingSegment = null;
      if (transcript?.segments) {
        matchingSegment = transcript.segments.find((s) =>
          s.text.toLowerCase().includes(content.toLowerCase())
        );
        if (!matchingSegment && transcript.segments.length > 0) {
          matchingSegment = transcript.segments[Math.floor(Math.random() * transcript.segments.length)];
        }
      }

      const replyText = matchingSegment
        ? `Based on the lecture at ${formatDuration(matchingSegment.startTime)}, the discussion mentions:\n\n> "${matchingSegment.text}"\n\n*Note: This response was generated offline using local transcript data.*`
        : `I couldn't reach the AI service to answer your question about "${content}". Please check that the backend server is running and try again.`;

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-reply`,
        role: 'assistant',
        content: replyText,
        citations: matchingSegment ? [
          {
            segmentId: matchingSegment.id,
            text: matchingSegment.text,
            startTime: matchingSegment.startTime,
            endTime: matchingSegment.endTime,
          }
        ] : undefined,
        createdAt: new Date().toISOString(),
      };
      setChatMessages((prev) => [...prev, assistantMsg]);
    }
  };

  if (loading && !lecture) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3">
        <Spinner className="h-8 w-8 text-indigo-500" />
        <p className="text-sm text-[var(--text-secondary)]">Loading lecture study companion…</p>
      </div>
    );
  }

  if (error && !lecture) {
    return (
      <div className="max-w-md mx-auto text-center py-20">
        <AlertCircle className="h-12 w-12 text-red-400 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">Lecture Not Found</h2>
        <p className="text-sm text-[var(--text-secondary)] mb-6">{error}</p>
        <Link href="/lectures">
          <Button>Back to Lectures</Button>
        </Link>
      </div>
    );
  }

  const isReady = lecture?.status === 'READY';
  let displayFileUrl = lecture?.fileUrl || undefined;
  if (displayFileUrl && displayFileUrl.startsWith('/')) {
    displayFileUrl = `${getBackendBaseUrl()}${displayFileUrl}`;
  }

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-4 mb-6"
      >
        <Link
          href="/lectures"
          id="lecture-detail-back"
          className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--color-surface)] transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-[var(--text-primary)] truncate">
            {lecture?.title}
          </h1>
          <div className="flex items-center gap-3 mt-1">
            <Badge
              variant={
                lecture?.status === 'READY'
                  ? 'success'
                  : lecture?.status === 'FAILED'
                  ? 'error'
                  : 'processing'
              }
              id="lecture-detail-status"
            >
              {lecture ? statusLabel[lecture.status] ?? lecture.status : ''}
            </Badge>
            <span className="text-xs text-[var(--text-muted)]">
              {lecture ? formatDuration(lecture.duration) : '--:--'}
            </span>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          loading={deleting}
          onClick={handleDelete}
          icon={<Trash2 className="h-3.5 w-3.5" />}
          id="lecture-delete-btn"
          className="text-[var(--text-muted)] hover:text-red-400 shrink-0"
          title="Delete this lecture"
        >
          <span className="hidden sm:inline">Delete</span>
        </Button>
      </motion.div>

      {/* Status banner: visible without scrolling on any screen size */}
      {lecture?.status === 'PROCESSING' && (
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm">
          <Spinner className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="text-[var(--text-primary)]">
            Creating your transcript and notes. This page updates by itself, usually within 1–3 minutes.
          </span>
        </div>
      )}
      {lecture?.status === 'FAILED' && (() => {
        const fe = friendlyError(lecture.error);
        return (
          <div role="alert" className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
              <div className="flex-1 min-w-[200px]">
                <p className="font-medium text-[var(--text-primary)]">{fe.title}</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{fe.hint}</p>
              </div>
              <Button size="sm" loading={retrying} onClick={handleRetryProcessing}>
                Retry
              </Button>
            </div>
            {lecture.error && (
              <details className="mt-2 text-xs text-[var(--text-muted)]">
                <summary className="cursor-pointer select-none">Technical details</summary>
                <p className="mt-1 break-words">{lecture.error}</p>
              </details>
            )}
          </div>
        );
      })()}

      {/* Split Layout */}
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Left: Video Player (60%) */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1 }}
          className="lg:w-[60%]"
        >
          <VideoPlayer
            ref={playerRef}
            src={displayFileUrl}
            type={/\.(mp3|m4a|wav|ogg|flac|mpga)$/i.test(lecture?.fileUrl || '') ? 'audio' : 'video'}
            id="lecture-video-player"
            onTimeUpdate={setCurrentTime}
          />

          {/* Lecture description */}
          {lecture?.description && (
          <div className="mt-4 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-color)] p-4">
            <h3 className="text-sm font-medium text-[var(--text-primary)] mb-2">About this lecture</h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {lecture?.description}
            </p>
          </div>
          )}
        </motion.div>

        {/* Right: Tabbed Panel (40%) */}
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2 }}
          className="lg:w-[40%] flex flex-col rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-color)] backdrop-blur-md overflow-hidden"
          style={{ height: 'calc(100vh - 12rem)' }}
        >
          {/* Tab bar */}
          <div className="flex border-b border-[var(--border-color)] bg-[var(--color-surface)]">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                id={`lecture-tab-${tab.key}`}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'flex-1 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 sm:px-4 py-2.5 sm:py-3 text-sm font-medium transition-all relative cursor-pointer',
                  activeTab === tab.key
                    ? 'text-[var(--color-primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                )}
              >
                <tab.icon className="h-4 w-4" />
                <span className="text-xs sm:text-sm">{tab.label}</span>
                {activeTab === tab.key && (
                  <motion.div
                    layoutId="active-tab-indicator"
                    className="absolute bottom-0 inset-x-0 h-0.5 bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-accent)]"
                  />
                )}
              </button>
            ))}
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-hidden">
            {activeTab === 'notes' && (
              notes ? (
                <NotesPanel
                  sections={notes.sections}
                  currentTime={currentTime}
                  onTimestampClick={handleTimestampClick}
                  onRegenerate={handleRegenerateNotes}
                  id="lecture-notes-panel"
                />
              ) : lecture?.status === 'PROCESSING' ? (
                <ProcessingState createdAt={lecture?.updatedAt} />
              ) : lecture?.status === 'FAILED' ? (
                <div className="flex flex-col items-center justify-center h-full p-6 text-center gap-3">
                  <AlertCircle className="h-8 w-8 text-red-400" />
                  <h4 className="text-sm font-medium text-red-400">Processing Failed</h4>
                  <p className="text-xs text-[var(--text-secondary)] max-w-[320px]">
                    {friendlyError(lecture?.error).hint}
                  </p>
                  <Button
                    size="sm"
                    loading={retrying}
                    onClick={handleRetryProcessing}
                    className="mt-2 text-xs"
                  >
                    Retry Processing
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-center h-full p-6 text-slate-500 text-sm">
                  No study notes found.
                </div>
              )
            )}
            
            {activeTab === 'chat' && (
              <ChatPanel
                messages={chatMessages}
                onSendMessage={handleSendMessage}
                onTimestampClick={handleTimestampClick}
                id="lecture-chat-panel"
              />
            )}
            
            {activeTab === 'quiz' && (
              <QuizPanel
                lectureId={id}
                ready={isReady}
                onTimestampClick={handleTimestampClick}
                id="lecture-quiz-panel"
              />
            )}

            {activeTab === 'transcript' && (
              transcript ? (
                <TranscriptPanel
                  segments={transcript.segments}
                  currentTime={currentTime}
                  onSegmentClick={handleTimestampClick}
                  id="lecture-transcript-panel"
                />
              ) : lecture?.status === 'PROCESSING' ? (
                <ProcessingState createdAt={lecture?.updatedAt} />
              ) : lecture?.status === 'FAILED' ? (
                <div className="flex flex-col items-center justify-center h-full p-6 text-center gap-3">
                  <AlertCircle className="h-8 w-8 text-red-400" />
                  <h4 className="text-sm font-medium text-red-400">Transcription Failed</h4>
                  <p className="text-xs text-[var(--text-secondary)] max-w-[320px]">
                    {friendlyError(lecture?.error).hint}
                  </p>
                  <Button
                    size="sm"
                    loading={retrying}
                    onClick={handleRetryProcessing}
                    className="mt-2 text-xs"
                  >
                    Retry Processing
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-center h-full p-6 text-slate-500 text-sm">
                  No transcript available.
                </div>
              )
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
