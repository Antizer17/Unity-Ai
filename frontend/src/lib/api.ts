import type {
  User,
  Lecture,
  Transcript,
  Note,
  Quiz,
  ChatSession,
  ChatMessage,
  ApiResponse,
  PaginatedResponse,
} from '@/types';
import {
  mockUser,
  mockLectures,
  mockTranscript,
  mockNotes,
  mockChatSession,
  mockChatMessages,
} from '@/lib/mock-data';

// ─── Helpers ──────────────────────────────────────────────────────────────────

let RAW_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api').trim();
if (!RAW_URL.startsWith('http://') && !RAW_URL.startsWith('https://')) {
  RAW_URL = `https://${RAW_URL}`;
}
const cleanUrl = RAW_URL.replace(/\/+$/, '');
const BASE_URL = cleanUrl.endsWith('/api') ? cleanUrl : `${cleanUrl}/api`;

export function getBackendBaseUrl(): string {
  return BASE_URL.replace(/\/api\/?$/, '');
}

/** Simulate network latency */
function delay(ms = 500): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Generic fetch wrapper (will replace mock data later) */
async function apiFetch<T>(
  endpoint: string,
  options?: RequestInit
): Promise<ApiResponse<T>> {
  try {
    const isFormData = options?.body instanceof FormData;
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const res = await fetch(`${BASE_URL}${cleanEndpoint}`, {
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...options?.headers,
      },
      ...options,
    });
    
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      let errMsg = errData.detail || `HTTP error! status: ${res.status}`;
      
      // FastAPI returns validation errors as an array of objects
      if (Array.isArray(errMsg)) {
        errMsg = errMsg.map((e: any) => `${e.loc?.join('.') || 'field'}: ${e.msg}`).join(', ');
      } else if (typeof errMsg === 'object') {
        errMsg = JSON.stringify(errMsg);
      }

      return {
        success: false,
        error: errMsg,
      };
    }
    
    const data = await res.json();
    return data;
  } catch (err: any) {
    return {
      success: false,
      error: err.message || 'Network error occurred',
    };
  }
}

// ─── Auth API ─────────────────────────────────────────────────────────────────

export const authApi = {
  async login(
    email: string,
    password: string
  ): Promise<ApiResponse<{ user: User; token: string }>> {
    void email;
    void password;
    await delay();
    return {
      success: true,
      data: { user: mockUser, token: 'mock-jwt-token-xyz' },
    };
  },

  async register(
    name: string,
    email: string,
    password: string
  ): Promise<ApiResponse<{ user: User; token: string }>> {
    void password;
    await delay();
    return {
      success: true,
      data: {
        user: { ...mockUser, name, email, id: 'user-new' },
        token: 'mock-jwt-token-new',
      },
    };
  },

  async getProfile(): Promise<ApiResponse<User>> {
    await delay();
    return { success: true, data: mockUser };
  },
};

// ─── Lectures API ─────────────────────────────────────────────────────────────

export const lecturesApi = {
  async getAll(
    page = 1,
    pageSize = 10
  ): Promise<PaginatedResponse<Lecture>> {
    const res = await apiFetch<Lecture[]>('/lectures');
    if (res.success && res.data) {
      return {
        success: true,
        data: res.data,
        items: res.data,
        total: res.data.length,
        page,
        pageSize,
      };
    }
    return {
      success: false,
      items: [],
      total: 0,
      page,
      pageSize,
      error: res.error,
    };
  },

  async getById(id: string): Promise<ApiResponse<Lecture>> {
    return apiFetch<Lecture>(`/lectures/${id}`);
  },

  async create(formData: FormData): Promise<ApiResponse<Lecture>> {
    return apiFetch<Lecture>('/lectures', {
      method: 'POST',
      body: formData,
    });
  },

  /**
   * Upload with real progress reporting (fetch can't report upload progress).
   * onProgress receives 0–100 as bytes are sent to the server.
   */
  createWithProgress(
    formData: FormData,
    onProgress: (percent: number) => void
  ): Promise<ApiResponse<Lecture>> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${BASE_URL}/lectures`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        let body: any = {};
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          /* non-JSON error page */
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(body);
        } else {
          const detail = body?.detail;
          resolve({
            success: false,
            error:
              typeof detail === 'string'
                ? detail
                : Array.isArray(detail)
                ? detail.map((d: any) => d.msg).join(', ')
                : `Upload failed (HTTP ${xhr.status})`,
          });
        }
      };
      xhr.onerror = () =>
        resolve({
          success: false,
          error: 'Could not reach the server. It may be waking up. Wait a few seconds and try again.',
        });
      xhr.send(formData);
    });
  },

  async retry(id: string): Promise<ApiResponse<Lecture>> {
    return apiFetch<Lecture>(`/lectures/${id}/retry`, {
      method: 'POST',
    });
  },

  async delete(id: string): Promise<ApiResponse<null>> {
    return apiFetch<null>(`/lectures/${id}`, {
      method: 'DELETE',
    });
  },
};

// ─── Transcripts API ──────────────────────────────────────────────────────────

export const transcriptsApi = {
  async getByLectureId(lectureId: string): Promise<ApiResponse<Transcript>> {
    return apiFetch<Transcript>(`/lectures/${lectureId}/transcript`);
  },
};

// ─── Notes API ────────────────────────────────────────────────────────────────

export const notesApi = {
  async getByLectureId(lectureId: string): Promise<ApiResponse<Note>> {
    return apiFetch<Note>(`/lectures/${lectureId}/notes`);
  },

  async regenerate(lectureId: string): Promise<ApiResponse<Note>> {
    return apiFetch<Note>(`/lectures/${lectureId}/notes/regenerate`, {
      method: 'POST',
    });
  },
};

// ─── Quiz API ─────────────────────────────────────────────────────────────────

export const quizApi = {
  /** Cached quiz for a lecture (404 → no quiz generated yet). */
  async get(lectureId: string): Promise<ApiResponse<Quiz>> {
    return apiFetch<Quiz>(`/lectures/${lectureId}/quiz`);
  },

  /** Generate a fresh quiz from the lecture's notes and transcript. */
  async generate(lectureId: string, numQuestions = 5): Promise<ApiResponse<Quiz>> {
    return apiFetch<Quiz>(`/lectures/${lectureId}/quiz`, {
      method: 'POST',
      body: JSON.stringify({ num_questions: numQuestions }),
    });
  },
};

// ─── Chat API ─────────────────────────────────────────────────────────────────

export const chatApi = {
  async createSession(
    lectureId: string
  ): Promise<ApiResponse<ChatSession>> {
    // Sessions are managed client-side for now
    return {
      success: true,
      data: {
        id: `chat-${Date.now()}`,
        lectureId,
        messages: [],
        createdAt: new Date().toISOString(),
      },
    };
  },

  /**
   * Send a message to the RAG-powered AI tutor for a specific lecture.
   * Calls POST /api/chat with { lecture_id, question }.
   */
  async sendMessage(
    lectureId: string,
    content: string
  ): Promise<ApiResponse<{ answer: string; timestamps: Array<{ start: number; end: number; formatted: string }> }>> {
    return apiFetch<{ answer: string; timestamps: Array<{ start: number; end: number; formatted: string }> }>(
      '/chat',
      {
        method: 'POST',
        body: JSON.stringify({
          lecture_id: lectureId,
          question: content,
        }),
      }
    );
  },

  /**
   * Send a message to the general-purpose AI tutor (no specific lecture context).
   * Used by the guest chat page.
   * Calls POST /api/chat/general with { lecture_id: "general", question }.
   */
  async sendGeneralMessage(
    content: string
  ): Promise<ApiResponse<{ answer: string; timestamps: Array<{ start: number; end: number; formatted: string }> }>> {
    return apiFetch<{ answer: string; timestamps: Array<{ start: number; end: number; formatted: string }> }>(
      '/chat/general',
      {
        method: 'POST',
        body: JSON.stringify({
          lecture_id: 'general',
          question: content,
        }),
      }
    );
  },

  async getHistory(
    sessionId: string
  ): Promise<ApiResponse<ChatSession>> {
    void sessionId;
    // Chat history is managed client-side for now
    return {
      success: true,
      data: {
        id: sessionId,
        lectureId: '',
        messages: [],
        createdAt: new Date().toISOString(),
      },
    };
  },
};

// ─── Unified API Client ──────────────────────────────────────────────────────

export const api = {
  auth: authApi,
  lectures: lecturesApi,
  transcripts: transcriptsApi,
  notes: notesApi,
  quiz: quizApi,
  chat: chatApi,
  /** Direct fetch (for future use) */
  fetch: apiFetch,
};

export default api;
