/**
 * MOD_04 — Behavioral Telemetry Computation Engine
 * Pure functions (no React) that compute all 12 BT metrics + anomaly flags
 * Reference: AI Context PRD Section 2.4
 */
import type {
  TelemetryEvent,
  BehavioralMetrics,
  PauseHistogram,
  AnomalyFlag,
} from '../types/events';

// ─── Helpers ────────────────────────────────────────────────────────────────

function getEventsByType(events: TelemetryEvent[], type: string): TelemetryEvent[] {
  return events.filter((e) => e.event_type === type);
}

function getSessionDurationMs(events: TelemetryEvent[]): number {
  if (events.length < 2) return 0;
  const first = new Date(events[0].timestamp).getTime();
  const last = new Date(events[events.length - 1].timestamp).getTime();
  return Math.max(last - first, 1);
}

// ─── BT_01: Typing Speed (WPM) ─────────────────────────────────────────────

function computeTypingSpeed(events: TelemetryEvent[]): number {
  const keystrokes = getEventsByType(events, 'KEYSTROKE');
  if (keystrokes.length < 2) return 0;

  // Calculate active typing duration (sum of gaps ≤3s between keystrokes)
  let activeMs = 0;
  for (let i = 1; i < keystrokes.length; i++) {
    const gap = new Date(keystrokes[i].timestamp).getTime() -
                new Date(keystrokes[i - 1].timestamp).getTime();
    if (gap <= 3000) activeMs += gap;
  }

  if (activeMs === 0) return 0;
  const activeMinutes = activeMs / 60000;
  // Standard: 5 characters = 1 word
  return Math.round((keystrokes.length / 5) / activeMinutes);
}

// ─── BT_02 & BT_03: Pause Frequency & Distribution ─────────────────────────

function computePauses(events: TelemetryEvent[]): {
  frequency: number;
  histogram: PauseHistogram;
} {
  const keystrokes = getEventsByType(events, 'KEYSTROKE');
  const histogram: PauseHistogram = { '3-5s': 0, '5-10s': 0, '10-30s': 0, '30s+': 0 };
  let pauseCount = 0;

  for (let i = 1; i < keystrokes.length; i++) {
    const gapMs = new Date(keystrokes[i].timestamp).getTime() -
                  new Date(keystrokes[i - 1].timestamp).getTime();
    const gapS = gapMs / 1000;

    if (gapS >= 3) {
      pauseCount++;
      if (gapS < 5) histogram['3-5s']++;
      else if (gapS < 10) histogram['5-10s']++;
      else if (gapS < 30) histogram['10-30s']++;
      else histogram['30s+']++;
    }
  }

  return { frequency: pauseCount, histogram };
}

// ─── BT_04: Delete-to-Type Ratio ────────────────────────────────────────────

function computeDeleteToTypeRatio(events: TelemetryEvent[]): number {
  const deletes = getEventsByType(events, 'DELETE');
  const keystrokes = getEventsByType(events, 'KEYSTROKE');

  let deleteChars = 0;
  for (const e of deletes) {
    const payload = e.payload as { deleted_text?: string; range?: { start: { line: number; column: number }; end: { line: number; column: number } } };
    if (payload.deleted_text) {
      deleteChars += payload.deleted_text.length;
    } else if (payload.range) {
      // Approximate from range
      deleteChars += Math.abs(
        (payload.range.end.line - payload.range.start.line) * 40 +
        (payload.range.end.column - payload.range.start.column)
      );
    } else {
      deleteChars += 1;
    }
  }

  const typedChars = keystrokes.length;
  if (typedChars === 0) return 0;
  return Math.min(deleteChars / typedChars, 2); // cap at 2
}

// ─── BT_05 & BT_06: Paste Frequency & Volume Ratio ─────────────────────────

function computePasteMetrics(events: TelemetryEvent[], currentCode: string): {
  frequency: number;
  volumeRatio: number;
} {
  const pastes = getEventsByType(events, 'PASTE');
  let totalPastedChars = 0;

  for (const e of pastes) {
    const payload = e.payload as { length?: number; content?: string };
    totalPastedChars += payload.length ?? payload.content?.length ?? 0;
  }

  const codeLength = currentCode.length || 1;
  return {
    frequency: pastes.length,
    volumeRatio: Math.min(totalPastedChars / codeLength, 2),
  };
}

// ─── BT_07: Iteration Velocity (runs/min) ───────────────────────────────────

function computeIterationVelocity(events: TelemetryEvent[]): number {
  const runs = getEventsByType(events, 'CODE_RUN');
  const durationMs = getSessionDurationMs(events);
  const minutes = durationMs / 60000;
  if (minutes < 0.5) return 0;
  return Math.round((runs.length / minutes) * 100) / 100;
}

// ─── BT_08: AI Dependency Score ─────────────────────────────────────────────

function computeAIDependency(events: TelemetryEvent[]): number {
  const aiRequests = getEventsByType(events, 'AI_ASSIST_REQUEST').length;
  const codeRuns = getEventsByType(events, 'CODE_RUN').length;
  const total = codeRuns + aiRequests;
  if (total === 0) return 0;
  return Math.round((aiRequests / total) * 100) / 100;
}

// ─── BT_09: Focus Stability ────────────────────────────────────────────────

function computeFocusStability(events: TelemetryEvent[]): number {
  const sessionDuration = getSessionDurationMs(events);
  if (sessionDuration === 0) return 1;

  let totalBlurMs = 0;
  let blurStart: number | null = null;

  for (const e of events) {
    if (e.event_type === 'TAB_BLUR') {
      blurStart = new Date(e.timestamp).getTime();
    } else if (e.event_type === 'TAB_FOCUS' && blurStart !== null) {
      totalBlurMs += new Date(e.timestamp).getTime() - blurStart;
      blurStart = null;
    }
  }

  return Math.round((1 - totalBlurMs / sessionDuration) * 100) / 100;
}

// ─── BT_10: Code Growth Linearity (Linear Regression R²) ───────────────────

function computeCodeGrowthLinearity(events: TelemetryEvent[]): number {
  // Collect (timestamp, LOC) pairs from FILE_SAVE events
  const saves = getEventsByType(events, 'FILE_SAVE');
  if (saves.length < 3) return 1; // not enough data

  const baseTime = new Date(events[0].timestamp).getTime();
  const points: { x: number; y: number }[] = saves.map((e) => ({
    x: (new Date(e.timestamp).getTime() - baseTime) / 1000,
    y: (e.payload as { lines_of_code?: number }).lines_of_code ?? 0,
  }));

  const n = points.length;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
  const sumX2 = points.reduce((s, p) => s + p.x * p.x, 0);
  const sumY2 = points.reduce((s, p) => s + p.y * p.y, 0);

  const ssXY = sumXY - (sumX * sumY) / n;
  const ssX = sumX2 - (sumX * sumX) / n;
  const ssY = sumY2 - (sumY * sumY) / n;

  if (ssX === 0 || ssY === 0) return 1;
  const r = ssXY / Math.sqrt(ssX * ssY);
  return Math.round(r * r * 100) / 100;
}

// ─── BT_11: Refactor Index ─────────────────────────────────────────────────

function computeRefactorIndex(events: TelemetryEvent[]): number {
  const deletes = getEventsByType(events, 'DELETE').length;
  const allEdits = getEventsByType(events, 'KEYSTROKE').length +
                   getEventsByType(events, 'PASTE').length +
                   deletes;
  if (allEdits === 0) return 0;
  return Math.round((deletes / allEdits) * 100) / 100;
}

// ─── BT_12: Cognitive Load Proxy ───────────────────────────────────────────

function computeCognitiveLoad(histogram: PauseHistogram): number {
  // Weighted average: heavier weight for longer pauses → higher load
  const weights = { '3-5s': 1, '5-10s': 2, '10-30s': 4, '30s+': 8 };
  const totalPauses =
    histogram['3-5s'] + histogram['5-10s'] +
    histogram['10-30s'] + histogram['30s+'];

  if (totalPauses === 0) return 0;

  const weighted =
    histogram['3-5s'] * weights['3-5s'] +
    histogram['5-10s'] * weights['5-10s'] +
    histogram['10-30s'] * weights['10-30s'] +
    histogram['30s+'] * weights['30s+'];

  // Normalize to 0-10 scale
  const raw = weighted / totalPauses;
  return Math.min(Math.round(raw * 12.5) / 10, 10);
}

// ═══════════════════════════════════════════════════════════════════════════
// PUBLIC API
// ═══════════════════════════════════════════════════════════════════════════

export function computeBehavioralMetrics(
  events: TelemetryEvent[],
  currentCode: string
): BehavioralMetrics {
  const pauses = computePauses(events);
  const pasteMetrics = computePasteMetrics(events, currentCode);

  return {
    bt_01_typing_speed_wpm: computeTypingSpeed(events),
    bt_02_pause_frequency: pauses.frequency,
    bt_03_pause_distribution: pauses.histogram,
    bt_04_delete_to_type_ratio: computeDeleteToTypeRatio(events),
    bt_05_paste_frequency: pasteMetrics.frequency,
    bt_06_paste_volume_ratio: pasteMetrics.volumeRatio,
    bt_07_iteration_velocity: computeIterationVelocity(events),
    bt_08_ai_dependency_score: computeAIDependency(events),
    bt_09_focus_stability: computeFocusStability(events),
    bt_10_code_growth_linearity: computeCodeGrowthLinearity(events),
    bt_11_refactor_index: computeRefactorIndex(events),
    bt_12_cognitive_load_proxy: computeCognitiveLoad(pauses.histogram),
  };
}

// ─── Anomaly Detection ──────────────────────────────────────────────────────

export function detectAnomalies(
  events: TelemetryEvent[],
  metrics: BehavioralMetrics
): AnomalyFlag[] {
  const flags: AnomalyFlag[] = [];
  const now = new Date().toISOString();

  // ANO_01: Bulk paste detected (>200 chars)
  const pastes = getEventsByType(events, 'PASTE');
  for (const e of pastes) {
    const len = (e.payload as { length?: number }).length ?? 0;
    if (len > 200) {
      flags.push({
        flag_id: 'ANO_01',
        name: 'bulk_paste_detected',
        trigger_description: `PASTE event with ${len} chars (threshold: 200)`,
        severity: 'high',
        triggered_at: e.timestamp,
        details: `Pasted ${len} characters at seq #${e.sequence_number}`,
      });
    }
  }

  // ANO_02: Typing speed spike (>120 WPM)
  if (metrics.bt_01_typing_speed_wpm > 120) {
    flags.push({
      flag_id: 'ANO_02',
      name: 'typing_speed_spike',
      trigger_description: `WPM ${metrics.bt_01_typing_speed_wpm} exceeds 120`,
      severity: 'medium',
      triggered_at: now,
    });
  }

  // ANO_03: Sudden code completion (>20 lines jump without proportional keystrokes)
  const saves = getEventsByType(events, 'FILE_SAVE');
  for (let i = 1; i < saves.length; i++) {
    const prevLOC = (saves[i - 1].payload as { lines_of_code?: number }).lines_of_code ?? 0;
    const currLOC = (saves[i].payload as { lines_of_code?: number }).lines_of_code ?? 0;
    const jump = currLOC - prevLOC;
    if (jump > 20) {
      // Count keystrokes between these two saves
      const prevSeq = saves[i - 1].sequence_number;
      const currSeq = saves[i].sequence_number;
      const keystrokesBetween = events.filter(
        (e) => e.event_type === 'KEYSTROKE' &&
               e.sequence_number > prevSeq &&
               e.sequence_number < currSeq
      ).length;
      // If keystrokes are less than 30% of the line jump * avg chars per line
      if (keystrokesBetween < jump * 10) {
        flags.push({
          flag_id: 'ANO_03',
          name: 'sudden_code_completion',
          trigger_description: `Code grew by ${jump} lines with only ${keystrokesBetween} keystrokes`,
          severity: 'critical',
          triggered_at: saves[i].timestamp,
        });
      }
    }
  }

  // ANO_04: Prolonged tab blur (>60 seconds)
  let blurStart: number | null = null;
  for (const e of events) {
    if (e.event_type === 'TAB_BLUR') {
      blurStart = new Date(e.timestamp).getTime();
    } else if (e.event_type === 'TAB_FOCUS' && blurStart !== null) {
      const blurDuration = new Date(e.timestamp).getTime() - blurStart;
      if (blurDuration > 60000) {
        flags.push({
          flag_id: 'ANO_04',
          name: 'prolonged_tab_blur',
          trigger_description: `Tab blur for ${Math.round(blurDuration / 1000)}s (threshold: 60s)`,
          severity: 'high',
          triggered_at: e.timestamp,
          details: `Candidate was away for ${Math.round(blurDuration / 1000)} seconds`,
        });
      }
      blurStart = null;
    }
  }

  // ANO_05: Zero AI usage + high paste ratio
  const aiRequests = getEventsByType(events, 'AI_ASSIST_REQUEST').length;
  if (aiRequests === 0 && metrics.bt_06_paste_volume_ratio > 0.3) {
    flags.push({
      flag_id: 'ANO_05',
      name: 'zero_ai_usage',
      trigger_description: `Zero AI requests with paste ratio ${metrics.bt_06_paste_volume_ratio.toFixed(2)} > 0.3`,
      severity: 'medium',
      triggered_at: now,
    });
  }

  return flags;
}
