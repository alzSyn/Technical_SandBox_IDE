/**
 * MOD_02 + MOD_03 — Event & Chat Type Definitions
 * Matches schemas from AI Context PRD Sections 2.2 & 2.3
 */

// ─── Editor Event Types ─────────────────────────────────────────────────────

export type EditorEventType =
  | 'KEYSTROKE'
  | 'PASTE'
  | 'DELETE'
  | 'SELECTION'
  | 'CURSOR_MOVE'
  | 'FILE_SAVE'
  | 'CODE_RUN'
  | 'TAB_BLUR'
  | 'TAB_FOCUS'
  | 'AI_ASSIST_REQUEST'
  | 'AI_ASSIST_RESPONSE';

export type EventCategory = 'editor' | 'ai_assist' | 'navigation' | 'system';

// ─── Position & Range ───────────────────────────────────────────────────────

export interface CursorPosition {
  line: number;
  column: number;
}

export interface SelectionRange {
  start: CursorPosition;
  end: CursorPosition;
}

// ─── Individual Event Payloads ──────────────────────────────────────────────

export interface KeystrokePayload {
  key: string;
  cursor_pos: CursorPosition;
}

export interface PastePayload {
  content: string;
  source: 'clipboard' | 'drag';
  length: number;
  cursor_pos: CursorPosition;
}

export interface DeletePayload {
  range: SelectionRange;
  deleted_text: string;
}

export interface SelectionPayload {
  range: SelectionRange;
}

export interface CursorMovePayload {
  from: CursorPosition;
  to: CursorPosition;
}

export interface FileSavePayload {
  snapshot_hash: string;
  lines_of_code: number;
  code_content: string;
}

export interface CodeRunPayload {
  trigger: 'manual' | 'auto_save';
  snapshot_hash: string;
}

export interface TabBlurPayload {
  duration_ms: number | null;
}

export interface TabFocusPayload {}

export interface AIAssistRequestPayload {
  query: string;
  context_lines: number[];
}

export interface AIAssistResponsePayload {
  response_id: string;
  tokens_used: number;
}

// ─── Union Payload Type ─────────────────────────────────────────────────────

export type EditorEventPayload =
  | KeystrokePayload
  | PastePayload
  | DeletePayload
  | SelectionPayload
  | CursorMovePayload
  | FileSavePayload
  | CodeRunPayload
  | TabBlurPayload
  | TabFocusPayload
  | AIAssistRequestPayload
  | AIAssistResponsePayload;

// ─── Standardized Telemetry Event ───────────────────────────────────────────

export interface TelemetryEvent {
  event_id: string;
  session_id: string;
  candidate_id: string;
  sequence_number: number;
  timestamp: string; // ISO-8601
  event_category: EventCategory;
  event_type: EditorEventType;
  payload: EditorEventPayload;
  derived_metrics_snapshot: {
    current_wpm: number | null;
    current_loc: number;
    ai_requests_remaining: number;
  };
}

// ─── Editor Configuration ───────────────────────────────────────────────────

export interface EditorConfig {
  editor_id: string;
  session_id: string;
  language: string;
  theme: 'vs-dark' | 'light';
  font_size: number;
  tab_size: number;
  auto_complete: false;
  linting_enabled: boolean;
  read_only_files: string[];
  starter_code: string | null;
  time_started: string;
  time_limit_ms: number;
}

// ─── Session State ──────────────────────────────────────────────────────────

export interface SessionState {
  session_id: string;
  candidate_id: string;
  challenge_title: string;
  challenge_description: string;
  language: string;
  time_limit_ms: number;
  time_started: string;
  ai_requests_remaining: number;
  ai_requests_total: number;
}

// ─── MOD_03: AI Chat Types ──────────────────────────────────────────────────

export type AIAgentType = 'hint' | 'explainer' | 'diagnostics' | 'supervisor';

export type AIResponseType =
  | 'hint'
  | 'explanation'
  | 'pseudo_code'
  | 'error_diagnosis'
  | 'documentation_link'
  | 'fallback';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  agent_type?: AIAgentType;
  response_type?: AIResponseType;
  tokens_used?: number;
  context_snapshot?: {
    code_snippet: string;
    cursor_line: number;
    language: string;
  };
}

export interface AISandboxRules {
  max_response_tokens: number;
  max_code_lines_in_response: number;
  allowed_response_types: AIResponseType[];
  rate_limiting: {
    max_requests_per_minute: number;
    max_requests_total: number;
    cooldown_after_limit_seconds: number;
  };
}

// ─── Execution & Submission Types ───────────────────────────────────────────

export interface TestCaseResult {
  id: number;
  input: string;
  expected_output: string;
  actual_output: string;
  passed: boolean;
  is_hidden: boolean;
}

export interface CodeRunResult {
  run_id: string;
  timestamp: string;
  status: 'success' | 'error' | 'timeout' | 'running';
  stdout: string;
  stderr: string;
  exit_code: number | null;
  execution_time_ms: number;
  memory_usage_mb: number;
  test_results: TestCaseResult[];
  tests_passed: number;
  tests_total: number;
}

export type SubmissionState =
  | 'idle'        // session active, not submitted
  | 'confirming'  // modal is open
  | 'submitting'  // submitting to backend
  | 'submitted';  // session locked

export type RightPanelTab = 'challenge' | 'ai' | 'terminal';

// ─── MOD_04: Behavioral Telemetry Types ─────────────────────────────────────

export interface PauseHistogram {
  '3-5s': number;
  '5-10s': number;
  '10-30s': number;
  '30s+': number;
}

export interface BehavioralMetrics {
  bt_01_typing_speed_wpm: number;
  bt_02_pause_frequency: number;
  bt_03_pause_distribution: PauseHistogram;
  bt_04_delete_to_type_ratio: number;
  bt_05_paste_frequency: number;
  bt_06_paste_volume_ratio: number;
  bt_07_iteration_velocity: number;
  bt_08_ai_dependency_score: number;
  bt_09_focus_stability: number;
  bt_10_code_growth_linearity: number;
  bt_11_refactor_index: number;
  bt_12_cognitive_load_proxy: number;
}

export type AnomalySeverity = 'medium' | 'high' | 'critical';

export interface AnomalyFlag {
  flag_id: string;
  name: string;
  trigger_description: string;
  severity: AnomalySeverity;
  triggered_at: string;
  details?: string;
}

export interface TelemetrySnapshot {
  snapshot_id: string;
  session_id: string;
  candidate_id: string;
  timestamp: string;
  metrics: BehavioralMetrics;
  anomaly_flags: AnomalyFlag[];
  event_count: number;
  session_duration_ms: number;
}

