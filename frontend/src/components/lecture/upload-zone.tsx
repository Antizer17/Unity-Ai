'use client';

import React, { useState, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Upload, FileAudio, FileVideo, X, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface UploadZoneProps {
  onFileSelect: (file: File | null) => void;
  /** Real upload progress (0–100) while the form is submitting; undefined when idle. */
  progress?: number;
  disabled?: boolean;
  maxSize?: number; // in MB
  id?: string;
}

// Must match ALLOWED_MEDIA_EXTENSIONS in backend/app/config.py
const ACCEPTED_EXTENSIONS = ['.mp3', '.m4a', '.wav', '.ogg', '.flac', '.webm', '.mp4', '.mov', '.mkv', '.mpeg', '.mpga'];

function extensionOf(name: string) {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}

export function UploadZone({ onFileSelect, progress, disabled = false, maxSize = 500, id = 'upload-zone' }: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    (file: File) => {
      if (!ACCEPTED_EXTENSIONS.includes(extensionOf(file.name))) {
        setError(`"${file.name}" isn't a supported audio or video file. Try MP3, M4A, WAV or MP4.`);
        return;
      }
      if (file.size > maxSize * 1024 * 1024) {
        setError(`That file is ${(file.size / 1024 / 1024).toFixed(0)} MB. The limit is ${maxSize} MB.`);
        return;
      }
      setError('');
      setSelectedFile(file);
      onFileSelect(file);
    },
    [maxSize, onFileSelect]
  );

  const clearFile = () => {
    setSelectedFile(null);
    setError('');
    onFileSelect(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const formatSize = (bytes: number) =>
    bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const uploading = progress !== undefined;
  const isVideo = selectedFile && ['.mp4', '.mov', '.mkv', '.webm', '.mpeg'].includes(extensionOf(selectedFile.name));

  return (
    <div id={id} className="w-full">
      {!selectedFile ? (
        <motion.div
          role="button"
          tabIndex={0}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files[0];
            if (file) handleFile(file);
          }}
          onClick={() => inputRef.current?.click()}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          className={cn(
            'relative cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/50',
            isDragging
              ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
              : 'border-[var(--border-color)] bg-[var(--bg-secondary)] hover:border-[var(--color-primary)]/60'
          )}
        >
          <input
            ref={inputRef}
            id={`${id}-input`}
            type="file"
            accept={ACCEPTED_EXTENSIONS.join(',') + ',audio/*,video/*'}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
            className="hidden"
          />

          <div className="flex flex-col items-center gap-4">
            <div className={cn('p-4 rounded-2xl transition-colors', isDragging ? 'bg-[var(--color-primary)]/20' : 'bg-[var(--color-surface)]')}>
              <Upload className={cn('h-10 w-10', isDragging ? 'text-[var(--color-primary)]' : 'text-[var(--text-muted)]')} />
            </div>
            <div>
              <p className="text-base font-medium text-[var(--text-primary)]">
                {isDragging ? 'Drop it here' : 'Drag your recording here'}
              </p>
              <p className="text-sm text-[var(--text-secondary)] mt-1">
                or <span className="text-[var(--color-primary)] font-medium underline underline-offset-2">browse your files</span>
              </p>
            </div>
            <div className="flex flex-wrap justify-center items-center gap-4 text-xs text-[var(--text-muted)]">
              <span className="flex items-center gap-1">
                <FileAudio className="h-3.5 w-3.5" /> MP3, M4A, WAV, OGG
              </span>
              <span className="flex items-center gap-1">
                <FileVideo className="h-3.5 w-3.5" /> MP4, MOV, WEBM
              </span>
              <span>· up to {maxSize} MB</span>
            </div>
            <p className="text-xs text-[var(--text-muted)] max-w-sm">
              Lecture on YouTube? Download it first (e.g. as MP4 or M4A), then upload the file here.
            </p>
          </div>
        </motion.div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-[var(--color-primary)]/10 shrink-0">
                {isVideo ? (
                  <FileVideo className="h-6 w-6 text-[var(--color-primary)]" />
                ) : (
                  <FileAudio className="h-6 w-6 text-[var(--color-primary)]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text-primary)] truncate">{selectedFile.name}</p>
                <p className="text-xs text-[var(--text-muted)]">{formatSize(selectedFile.size)}</p>
              </div>
            </div>
            {!uploading && !disabled && (
              <button
                type="button"
                id={`${id}-clear`}
                onClick={clearFile}
                aria-label="Remove file"
                className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--color-surface)] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {uploading ? (
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-[var(--text-secondary)]">
                  {progress! < 100 ? 'Uploading…' : 'Upload finished, starting processing…'}
                </span>
                <span className="text-[var(--color-primary)] font-medium">{progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--color-surface)] overflow-hidden">
                <motion.div
                  animate={{ width: `${progress}%` }}
                  className="h-full rounded-full [background-image:var(--gradient-primary)]"
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 mt-3 text-sm text-emerald-400">
              <CheckCircle className="h-4 w-4" />
              Ready to upload
            </div>
          )}
        </div>
      )}

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
    </div>
  );
}

export default UploadZone;
