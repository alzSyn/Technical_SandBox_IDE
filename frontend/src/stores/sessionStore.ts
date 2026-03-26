/**
 * Session & Telemetry Store (Zustand)
 * Manages session state, event buffering, sequence tracking, and AI chat.
 */
import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import type {
  TelemetryEvent,
  EditorEventType,
  EventCategory,
  EditorEventPayload,
  ChatMessage,
  CodeRunResult,
  SubmissionState,
  RightPanelTab,
  BehavioralMetrics,
  AnomalyFlag,
  TelemetrySnapshot,
} from '../types/events';

// ─── Store Shape ────────────────────────────────────────────────────────────

interface SessionStore {
  // Session identity
  session_id: string;
  candidate_id: string;

  // Challenge info
  challenge_title: string;
  challenge_description: string;
  language: string;
  time_limit_ms: number;
  time_started: string;

  // AI budget
  ai_requests_remaining: number;
  ai_requests_total: number;

  // Telemetry
  sequence_counter: number;
  event_buffer: TelemetryEvent[];
  current_loc: number;
  current_wpm: number | null;

  // AI Chat (MOD_03)
  chat_messages: ChatMessage[];
  is_ai_loading: boolean;
  ai_cooldown_until: number | null;
  ai_requests_this_minute: number;

  // Editor state for context injection
  current_code: string;
  current_cursor_line: number;

  // Execution state
  is_running: boolean;
  run_output: CodeRunResult | null;
  run_history: CodeRunResult[];

  // Submission state
  submission_state: SubmissionState;
  submission_timestamp: string | null;

  // UI state
  active_tab: RightPanelTab;

  // MOD_04: Behavioral Telemetry
  all_events: TelemetryEvent[];
  behavioral_metrics: BehavioralMetrics | null;
  anomaly_flags: AnomalyFlag[];
  telemetry_snapshots: TelemetrySnapshot[];

  // Actions
  initSession: (opts: {
    session_id: string;
    candidate_id: string;
    challenge_title: string;
    challenge_description: string;
    language: string;
    time_limit_ms: number;
    ai_requests_total: number;
  }) => void;

  pushEvent: (
    event_type: EditorEventType,
    event_category: EventCategory,
    payload: EditorEventPayload
  ) => void;

  flushBuffer: () => TelemetryEvent[];
  updateLOC: (loc: number) => void;
  updateWPM: (wpm: number) => void;
  updateCode: (code: string) => void;
  updateCursorLine: (line: number) => void;
  decrementAIBudget: () => void;

  // Chat actions (MOD_03)
  addChatMessage: (msg: ChatMessage) => void;
  setAILoading: (loading: boolean) => void;
  setCooldown: (until: number | null) => void;
  incrementMinuteRequests: () => void;
  resetMinuteRequests: () => void;

  // Execution actions
  setRunning: (running: boolean) => void;
  setRunOutput: (output: CodeRunResult) => void;
  clearRunOutput: () => void;

  // Submission actions
  setSubmissionState: (state: SubmissionState) => void;
  submitSession: () => void;

  // UI actions
  setActiveTab: (tab: RightPanelTab) => void;

  // MOD_04: Telemetry actions
  appendToAllEvents: (events: TelemetryEvent[]) => void;
  setBehavioralMetrics: (metrics: BehavioralMetrics) => void;
  setAnomalyFlags: (flags: AnomalyFlag[]) => void;
  addTelemetrySnapshot: (snapshot: TelemetrySnapshot) => void;
  getAllEvents: () => TelemetryEvent[];
}

// ─── Store Implementation ───────────────────────────────────────────────────

export const useSessionStore = create<SessionStore>((set, get) => ({
  // Defaults
  session_id: '',
  candidate_id: '',
  challenge_title: '',
  challenge_description: '',
  language: 'python',
  time_limit_ms: 3600000,
  time_started: '',
  ai_requests_remaining: 30,
  ai_requests_total: 30,
  sequence_counter: 0,
  event_buffer: [],
  current_loc: 0,
  current_wpm: null,

  // MOD_03 defaults
  chat_messages: [],
  is_ai_loading: false,
  ai_cooldown_until: null,
  ai_requests_this_minute: 0,
  current_code: '',
  current_cursor_line: 1,

  // Execution defaults
  is_running: false,
  run_output: null,
  run_history: [],

  // Submission defaults
  submission_state: 'idle',
  submission_timestamp: null,

  // UI defaults
  active_tab: 'challenge',

  // MOD_04 defaults
  all_events: [],
  behavioral_metrics: null,
  anomaly_flags: [],
  telemetry_snapshots: [],

  initSession: (opts) =>
    set({
      session_id: opts.session_id,
      candidate_id: opts.candidate_id,
      challenge_title: opts.challenge_title,
      challenge_description: opts.challenge_description,
      language: opts.language,
      time_limit_ms: opts.time_limit_ms,
      time_started: new Date().toISOString(),
      ai_requests_remaining: opts.ai_requests_total,
      ai_requests_total: opts.ai_requests_total,
      sequence_counter: 0,
      event_buffer: [],
      current_loc: 0,
      current_wpm: null,
      chat_messages: [],
      is_ai_loading: false,
      ai_cooldown_until: null,
      ai_requests_this_minute: 0,
      current_code: '',
      current_cursor_line: 1,
    }),

  pushEvent: (event_type, event_category, payload) => {
    const state = get();
    const nextSeq = state.sequence_counter + 1;

    const event: TelemetryEvent = {
      event_id: uuidv4(),
      session_id: state.session_id,
      candidate_id: state.candidate_id,
      sequence_number: nextSeq,
      timestamp: new Date().toISOString(),
      event_category,
      event_type,
      payload,
      derived_metrics_snapshot: {
        current_wpm: state.current_wpm,
        current_loc: state.current_loc,
        ai_requests_remaining: state.ai_requests_remaining,
      },
    };

    set({
      sequence_counter: nextSeq,
      event_buffer: [...state.event_buffer, event],
      all_events: [...state.all_events, event],
    });
  },

  flushBuffer: () => {
    const buffer = get().event_buffer;
    set({ event_buffer: [] });
    return buffer;
  },

  updateLOC: (loc) => set({ current_loc: loc }),
  updateWPM: (wpm) => set({ current_wpm: wpm }),
  updateCode: (code) => set({ current_code: code }),
  updateCursorLine: (line) => set({ current_cursor_line: line }),
  decrementAIBudget: () =>
    set((s) => ({
      ai_requests_remaining: Math.max(0, s.ai_requests_remaining - 1),
    })),

  // MOD_03 actions
  addChatMessage: (msg) =>
    set((s) => ({ chat_messages: [...s.chat_messages, msg] })),
  setAILoading: (loading) => set({ is_ai_loading: loading }),
  setCooldown: (until) => set({ ai_cooldown_until: until }),
  incrementMinuteRequests: () =>
    set((s) => ({ ai_requests_this_minute: s.ai_requests_this_minute + 1 })),
  resetMinuteRequests: () => set({ ai_requests_this_minute: 0 }),

  // Execution actions
  setRunning: (running) => set({ is_running: running }),
  setRunOutput: (output) =>
    set((s) => ({
      run_output: output,
      run_history: [...s.run_history, output],
    })),
  clearRunOutput: () => set({ run_output: null }),

  // Submission actions
  setSubmissionState: (state) => set({ submission_state: state }),
  submitSession: () =>
    set({
      submission_state: 'submitted',
      submission_timestamp: new Date().toISOString(),
    }),

  // UI actions
  setActiveTab: (tab) => set({ active_tab: tab }),

  // MOD_04 actions
  appendToAllEvents: (events) =>
    set((s) => ({ all_events: [...s.all_events, ...events] })),
  setBehavioralMetrics: (metrics) => set({ behavioral_metrics: metrics }),
  setAnomalyFlags: (flags) => set({ anomaly_flags: flags }),
  addTelemetrySnapshot: (snapshot) =>
    set((s) => ({ telemetry_snapshots: [...s.telemetry_snapshots, snapshot] })),
  getAllEvents: () => get().all_events,
}));
