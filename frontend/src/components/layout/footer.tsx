import React from 'react';
import { getBackendBaseUrl } from '@/lib/api';

const REPO_URL = 'https://github.com/Antizer17/Unity-Ai';

const linkClass = 'text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors';

export function Footer() {
  return (
    <footer id="footer" className="w-full border-t border-[var(--border-color)] bg-[var(--bg-secondary)]/90 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center text-[var(--text-secondary)]">
            <span className="text-sm font-medium">
              © {new Date().getFullYear()} UnityAI · Built at Cybernauts 2026
            </span>
          </div>
          <div className="flex items-center gap-6">
            <a href={REPO_URL} id="footer-github" target="_blank" rel="noopener noreferrer" className={linkClass}>
              GitHub
            </a>
            <a href={`${getBackendBaseUrl()}/docs`} id="footer-api-docs" target="_blank" rel="noopener noreferrer" className={linkClass}>
              API Docs
            </a>
            <a href={`${REPO_URL}/issues`} id="footer-issues" target="_blank" rel="noopener noreferrer" className={linkClass}>
              Report an issue
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
