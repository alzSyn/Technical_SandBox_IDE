/**
 * useTelemetryEngine — React hook that runs the MOD_04 computation loop
 * Computes behavioral metrics every 5s, checks anomalies, builds snapshots every 10s
 */
import { useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useSessionStore } from '../stores/sessionStore';
import { computeBehavioralMetrics, detectAnomalies } from '../telemetry/telemetryEngine';
import { flushTelemetrySnapshot } from '../services/telemetryService';

export function useTelemetryEngine() {
  const snapshotCounterRef = useRef(0);

  useEffect(() => {
    // Compute metrics every 5 seconds
    const computeInterval = setInterval(() => {
      const state = useSessionStore.getState();
      if (state.all_events.length === 0 || state.submission_state === 'submitted') return;

      const metrics = computeBehavioralMetrics(state.all_events, state.current_code);
      const flags = detectAnomalies(state.all_events, metrics);

      state.setBehavioralMetrics(metrics);
      state.setAnomalyFlags(flags);

      // Update WPM from computed metrics
      state.updateWPM(metrics.bt_01_typing_speed_wpm);

      // Log metrics to console for debugging
      console.log('[MOD_04] Behavioral Metrics:', {
        wpm: metrics.bt_01_typing_speed_wpm,
        pauses: metrics.bt_02_pause_frequency,
        deleteRatio: metrics.bt_04_delete_to_type_ratio,
        focusStability: metrics.bt_09_focus_stability,
        aiDependency: metrics.bt_08_ai_dependency_score,
        cognitiveLoad: metrics.bt_12_cognitive_load_proxy,
      });

      if (flags.length > 0) {
        console.warn('[MOD_04] Anomaly Flags:', flags.map((f) => `${f.flag_id}: ${f.name}`));
      }

      // Build and flush snapshot every 10 seconds (every 2nd compute cycle)
      snapshotCounterRef.current++;
      if (snapshotCounterRef.current % 2 === 0) {
        const sessionStart = new Date(state.time_started).getTime();
        const snapshot = {
          snapshot_id: uuidv4(),
          session_id: state.session_id,
          candidate_id: state.candidate_id,
          timestamp: new Date().toISOString(),
          metrics,
          anomaly_flags: flags,
          event_count: state.all_events.length,
          session_duration_ms: Date.now() - sessionStart,
        };

        state.addTelemetrySnapshot(snapshot);
        flushTelemetrySnapshot(snapshot);
      }
    }, 5000);

    return () => clearInterval(computeInterval);
  }, []);
}
