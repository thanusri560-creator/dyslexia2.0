/**
 * Typed Client API Client for Dyslexia Research Platform
 */

import {
  Study,
  Participant,
  ResearchSession,
  TaskDefinition,
  StimulusPack,
  TaskResponse,
  Recording,
  AudioAnalysis,
  DashboardMetrics,
  DataQualityReport,
  AuditLog,
  Researcher,
  ChildDyslexiaVoiceFeatures
} from '../../types/index.ts';

const TOKEN_KEY = 'dyslexia_research_auth_token';

export class ApiClient {
  private static memoryToken: string | null = null;

  private static getToken(): string | null {
    if (this.memoryToken) return this.memoryToken;
    try {
      const stored = window.localStorage.getItem(TOKEN_KEY);
      if (stored) {
        this.memoryToken = stored;
        return stored;
      }
    } catch {
      // Third-party iframe may block localStorage; fall back to memoryToken
    }
    return this.memoryToken;
  }

  public static setToken(token: string): void {
    this.memoryToken = token;
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
    } catch {
      // Keep token in memory if localStorage is blocked
    }
  }

  public static clearToken(): void {
    this.memoryToken = null;
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Ignore storage access errors
    }
  }

  public static hasToken(): boolean {
    return !!this.getToken();
  }

  public static getAuthHeader(): Record<string, string> {
    const token = this.getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  private static async request<T>(
    endpoint: string,
    options: RequestInit = {},
    allowRetry: boolean = true
  ): Promise<T> {
    const headers = {
      'Content-Type': 'application/json',
      ...this.getAuthHeader(),
      ...(options.headers || {})
    };

    const method = (options.method || 'GET').toUpperCase();
    const res = await fetch(endpoint, {
      credentials: 'include',
      ...options,
      headers
    });

    const contentType = res.headers.get('content-type') || '';

    // If an iframe auth-bridge 302 redirect turned a POST/PUT into a GET (405/404)
    // or returned HTML while refreshing session cookies, warm /health and retry once.
    if (
      allowRetry &&
      (res.redirected ||
        (!contentType.includes('application/json') && res.status !== 204) ||
        (method !== 'GET' && (res.status === 404 || res.status === 405)))
    ) {
      // If hosted under a subpath and root-relative /api/* returned non-JSON 404, try subpath-relative URL
      if (
        res.status === 404 &&
        !contentType.includes('application/json') &&
        endpoint.startsWith('/') &&
        typeof window !== 'undefined' &&
        window.location.pathname &&
        window.location.pathname !== '/'
      ) {
        try {
          const baseDir = window.location.pathname.endsWith('/')
            ? window.location.pathname
            : window.location.pathname.substring(0, window.location.pathname.lastIndexOf('/') + 1);
          const subEndpoint = `${baseDir}${endpoint.slice(1)}`;
          if (subEndpoint !== endpoint) {
            return await this.request<T>(subEndpoint, options, false);
          }
        } catch {
          // Fall through to standard retry
        }
      }

      try {
        await fetch('/health', { credentials: 'include', cache: 'no-store' });
        return await this.request<T>(endpoint, options, false);
      } catch {
        // Fall through to normal error handling below
      }
    }

    if (res.status === 401) {
      this.clearToken();
      window.dispatchEvent(new Event('auth:unauthorized'));
    }

    if (!res.ok) {
      let errorMsg = `Request failed (${res.status})`;
      try {
        if (contentType.includes('application/json')) {
          const errJson = await res.json();
          errorMsg = errJson.message || errJson.error || errorMsg;
        } else {
          const targetUrl = res.url || endpoint;
          errorMsg = `Request failed (${res.status}) at ${targetUrl} [${contentType || 'non-json'}]`;
        }
      } catch {
        // use default
      }
      throw new Error(errorMsg);
    }

    if (!contentType.includes('application/json')) {
      throw new Error('Unexpected response from server. Please refresh the preview page and try again.');
    }

    return res.json();
  }

  // --- Auth ---
  public static async login(username: string, password: string): Promise<{ token: string; user: Researcher }> {
    const data = await this.request<{ token: string; user: Researcher }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    this.setToken(data.token);
    return data;
  }

  public static async getMe(): Promise<{ user: Researcher }> {
    return this.request<{ user: Researcher }>('/api/auth/me');
  }

  public static async logout(): Promise<void> {
    try {
      await this.request('/api/auth/logout', { method: 'POST' });
    } finally {
      this.clearToken();
    }
  }

  // --- Studies ---
  public static async getStudies(status?: string): Promise<{ studies: Study[] }> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return this.request<{ studies: Study[] }>(`/api/studies${q}`);
  }

  public static async getStudy(id: string): Promise<{ study: Study }> {
    return this.request<{ study: Study }>(`/api/studies/${id}`);
  }

  public static async createStudy(data: Partial<Study>): Promise<{ study: Study }> {
    return this.request<{ study: Study }>('/api/studies', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public static async updateStudy(id: string, data: Partial<Study>): Promise<{ study: Study }> {
    return this.request<{ study: Study }>(`/api/studies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  // --- Participants ---
  public static async getParticipants(studyId?: string, search?: string): Promise<{ participants: Participant[] }> {
    const params = new URLSearchParams();
    if (studyId) params.append('study_id', studyId);
    if (search) params.append('search', search);
    return this.request<{ participants: Participant[] }>(`/api/participants?${params.toString()}`);
  }

  public static async getParticipant(id: string): Promise<{ participant: Participant; sessions: ResearchSession[]; authorizations: any[] }> {
    return this.request<{ participant: Participant; sessions: ResearchSession[]; authorizations: any[] }>(`/api/participants/${id}`);
  }

  public static async createParticipant(data: any): Promise<{ participant: Participant }> {
    return this.request<{ participant: Participant }>('/api/participants', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public static async authorizeParticipant(id: string, protocolRef: string, notes?: string): Promise<any> {
    return this.request(`/api/participants/${id}/authorize`, {
      method: 'POST',
      body: JSON.stringify({ protocol_reference: protocolRef, notes })
    });
  }

  // --- Sessions ---
  public static async getSessions(studyId?: string, participantId?: string, status?: string): Promise<{ sessions: ResearchSession[] }> {
    const params = new URLSearchParams();
    if (studyId) params.append('study_id', studyId);
    if (participantId) params.append('participant_id', participantId);
    if (status) params.append('status', status);
    return this.request<{ sessions: ResearchSession[] }>(`/api/sessions?${params.toString()}`);
  }

  public static async getSession(id: string): Promise<{ session: ResearchSession; tasks: TaskDefinition[]; stimulusItems: any[]; responses: any[] }> {
    return this.request<{ session: ResearchSession; tasks: TaskDefinition[]; stimulusItems: any[]; responses: any[] }>(`/api/sessions/${id}`);
  }

  public static async createSession(data: any): Promise<{ session: ResearchSession }> {
    return this.request<{ session: ResearchSession }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public static async updateSessionStatus(id: string, status: string, notes?: string): Promise<{ session: ResearchSession }> {
    return this.request<{ session: ResearchSession }>(`/api/sessions/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, notes })
    });
  }

  public static async reopenSession(id: string, reason: string): Promise<{ session: ResearchSession }> {
    return this.request<{ session: ResearchSession }>(`/api/sessions/${id}/reopen`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  }

  public static async getSessionFluency(id: string): Promise<{
    session_id: string;
    summary: {
      total_responses: number;
      tasks_completed_count: number;
      average_wpm: number;
      average_accuracy: number;
      total_words_correct: number;
      total_target_words: number;
      total_hesitations: number;
      total_pauses: number;
      total_speech_duration_ms: number;
      overall_fluency_band: string;
    };
    tasks_summary: Array<{
      task_code: string;
      task_name: string;
      completed_count: number;
      avg_accuracy: number | null;
      avg_wpm: number | null;
    }>;
    items: any[];
  }> {
    return this.request(`/api/sessions/${id}/fluency`);
  }

  // --- Tasks & Stimulus ---
  public static async getTasks(): Promise<{ tasks: TaskDefinition[] }> {
    return this.request<{ tasks: TaskDefinition[] }>('/api/tasks');
  }

  public static async getStimulusPacks(): Promise<{ packs: StimulusPack[] }> {
    return this.request<{ packs: StimulusPack[] }>('/api/stimulus/packs');
  }

  public static async getStimulusPack(id: string): Promise<{ pack: StimulusPack; items: any[] }> {
    return this.request<{ pack: StimulusPack; items: any[] }>(`/api/stimulus/packs/${id}`);
  }

  public static async importStimulusPack(data: any): Promise<{ stimulus_pack: StimulusPack; imported_items_count: number }> {
    return this.request<{ stimulus_pack: StimulusPack; imported_items_count: number }>('/api/stimulus/packs/import', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public static async getAdminCurriculum(): Promise<{
    pack_id: string;
    pack_code: string;
    pack_name: string;
    pack_version: string;
    words: string[];
    pseudowords: string[];
    sentences: string[];
    paragraphs: string[];
    synonyms: Array<{ word: string; synonym: string }>;
    task_item_counts: Record<string, number>;
  }> {
    return this.request('/api/stimulus/admin/curriculum');
  }

  public static async saveAdminCurriculum(data: {
    pack_id?: string;
    words: string[];
    pseudowords?: string[];
    sentences: string[];
    paragraphs: string[];
    synonyms: Array<{ word: string; synonym: string }>;
    letters?: string[];
    grade_level?: string;
  }): Promise<{ success: boolean; message: string; counts?: Record<string, number> }> {
    return this.request<{ success: boolean; message: string; counts?: Record<string, number> }>('/api/stimulus/admin/curriculum', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public static async generateDynamicCurriculum(gradeLevel: string, theme?: string): Promise<{
    success: boolean;
    grade_level: string;
    theme: string;
    model: string;
    curriculum: {
      words: string[];
      pseudowords: string[];
      sentences: string[];
      paragraphs: string[];
      synonyms: Array<{ word: string; synonym: string }>;
    };
  }> {
    return this.request('/api/stimulus/admin/generate', {
      method: 'POST',
      body: JSON.stringify({ grade_level: gradeLevel, theme })
    });
  }

  // --- Responses ---
  public static async getResponses(filters: Record<string, string> = {}): Promise<{ responses: TaskResponse[] }> {
    const cleanFilters: Record<string, string> = {};
    for (const [k, v] of Object.entries(filters)) {
      if (v) cleanFilters[k] = v;
    }
    const params = new URLSearchParams(cleanFilters);
    return this.request<{ responses: TaskResponse[] }>(`/api/responses?${params.toString()}`);
  }

  public static async saveResponse(data: Partial<TaskResponse>): Promise<{ response: TaskResponse }> {
    return this.request<{ response: TaskResponse }>('/api/responses', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  public static async reviewResponse(
    id: string,
    data: { researcher_verified_value: string; verification_status: string; notes?: string; accuracy_score?: number | null }
  ): Promise<{ response: TaskResponse }> {
    return this.request<{ response: TaskResponse }>(`/api/responses/${id}/review`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  // --- Recordings ---
  public static async uploadRecording(formData: FormData): Promise<{
    success: boolean;
    recording: Recording;
    response_id: string;
    analysis?: AudioAnalysis | null;
  }> {
    const token = this.getToken();
    const res = await fetch('/api/recordings/upload', {
      method: 'POST',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Upload failed' }));
      throw new Error(err.message || 'Upload failed');
    }

    return res.json();
  }

  public static getAudioUrl(recordingId: string): string {
    const token = this.getToken();
    return `/api/recordings/${recordingId}/audio?token=${encodeURIComponent(token || '')}`;
  }

  public static async triggerAnalysis(recordingId: string): Promise<{ success: boolean; analysis: AudioAnalysis }> {
    return this.request(`/api/recordings/${recordingId}/analyze`, { method: 'POST' });
  }

  // --- Dataset & Metrics ---
  public static async getDataset(params: Record<string, any> = {}): Promise<{ data: any[]; pagination: any }> {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        query.append(k, String(v));
      }
    }
    return this.request<{ data: any[]; pagination: any }>(`/api/dataset?${query.toString()}`);
  }

  public static async getMetrics(): Promise<{ metrics: DashboardMetrics }> {
    return this.request<{ metrics: DashboardMetrics }>('/api/dataset/metrics');
  }

  public static async getQualityReport(): Promise<{ report: DataQualityReport }> {
    return this.request<{ report: DataQualityReport }>('/api/dataset/quality');
  }

  public static async getAuditLogs(limit: number = 50): Promise<{ logs: AuditLog[] }> {
    return this.request<{ logs: AuditLog[] }>(`/api/dataset/audit-logs?limit=${limit}`);
  }

  // --- Child Voice Features (Dyslexia Biomarkers) ---
  public static async getChildFeatures(params: {
    study_id?: string;
    grade?: string;
    participant_id?: string;
    session_id?: string;
  } = {}): Promise<{
    success: boolean;
    count: number;
    features: ChildDyslexiaVoiceFeatures[];
  }> {
    const query = new URLSearchParams();
    if (params.study_id) query.append('study_id', params.study_id);
    if (params.grade) query.append('grade', params.grade);
    if (params.participant_id) query.append('participant_id', params.participant_id);
    if (params.session_id) query.append('session_id', params.session_id);
    const qStr = query.toString();
    return this.request<{ success: boolean; count: number; features: ChildDyslexiaVoiceFeatures[] }>(
      `/api/export/child-features${qStr ? `?${qStr}` : ''}`
    );
  }

  public static getChildFeaturesCsvUrl(params: {
    study_id?: string;
    grade?: string;
    participant_id?: string;
    session_id?: string;
  } = {}): string {
    const token = this.getToken();
    const query = new URLSearchParams();
    if (params.study_id) query.append('study_id', params.study_id);
    if (params.grade) query.append('grade', params.grade);
    if (params.participant_id) query.append('participant_id', params.participant_id);
    if (params.session_id) query.append('session_id', params.session_id);
    if (token) query.append('token', token);
    const qStr = query.toString();
    return `/api/export/child-features-csv${qStr ? `?${qStr}` : ''}`;
  }

  public static getDatasetExportUrl(format: 'csv' | 'xlsx', params: Record<string, string> = {}): string {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v) query.append(k, v);
    }
    const qStr = query.toString();
    return `/api/export/${format}${qStr ? `?${qStr}` : ''}`;
  }

  /**
   * Authenticated file download via fetch + Blob so Bearer auth is always sent
   * (prevents 401 errors on direct href/window.location redirects).
   */
  public static async downloadAuthenticatedFile(url: string, fallbackFilename: string): Promise<void> {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: this.getAuthHeader()
    });

    if (res.status === 401) {
      this.clearToken();
      window.dispatchEvent(new Event('auth:unauthorized'));
      throw new Error('Authentication expired. Please log in again.');
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: `Export failed (${res.status})` }));
      throw new Error(err.message || `Export failed (${res.status})`);
    }

    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const filename = match?.[1] || fallbackFilename;

    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
  }

  // --- Speech & Audio Synthesis (Indian Accent / TTS) ---
  public static async speakStimulus(
    text: string,
    accent: 'en-IN' | 'en-US' | 'en-GB' = 'en-IN',
    speed?: number
  ): Promise<{
    success: boolean;
    accent: string;
    mimeType: string;
    audioDataUrl: string;
  }> {
    return this.request<{
      success: boolean;
      accent: string;
      mimeType: string;
      audioDataUrl: string;
    }>('/api/stimulus/speak', {
      method: 'POST',
      body: JSON.stringify({ text, accent, speed })
    });
  }

  public static getTtsAudioUrl(
    text: string,
    accent: 'en-IN' | 'en-US' | 'en-GB' = 'en-IN',
    speed?: number
  ): string {
    const token = this.getToken();
    const query = new URLSearchParams();
    query.append('text', text);
    query.append('accent', accent);
    if (speed !== undefined) query.append('speed', String(speed));
    if (token) query.append('token', token);
    return `/api/stimulus/tts-audio?${query.toString()}`;
  }
}

