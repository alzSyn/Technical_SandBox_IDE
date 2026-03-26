/**
 * TelemetryBar — Live behavioral metrics status bar
 * Shows real-time BT metrics + anomaly flag badges
 */
import { Activity, Brain, Eye, Keyboard, Clipboard, Zap, AlertTriangle } from 'lucide-react';
import { useSessionStore } from '../../stores/sessionStore';
import './TelemetryBar.css';

const SEVERITY_COLORS: Record<string, string> = {
  medium: 'var(--status-warning)',
  high: '#f97316',
  critical: 'var(--status-recording)',
};

export default function TelemetryBar() {
  const metrics = useSessionStore((s) => s.behavioral_metrics);
  const flags = useSessionStore((s) => s.anomaly_flags);
  const allEventsCount = useSessionStore((s) => s.all_events.length);

  if (!metrics && allEventsCount === 0) {
    return (
      <div className="telemetry-bar telemetry-bar--empty">
        <Activity size={12} />
        <span>Telemetry: Waiting for activity...</span>
      </div>
    );
  }

  // Deduplicate anomaly flags by flag_id (show latest)
  const uniqueFlags = flags.reduce<typeof flags>((acc, flag) => {
    const existing = acc.findIndex((f) => f.flag_id === flag.flag_id);
    if (existing >= 0) acc[existing] = flag;
    else acc.push(flag);
    return acc;
  }, []);

  return (
    <div className="telemetry-bar">
      <div className="telemetry-bar__metrics">
        <div className="telemetry-bar__metric" title="Typing Speed (BT_01)">
          <Keyboard size={11} />
          <span>{metrics?.bt_01_typing_speed_wpm ?? 0} WPM</span>
        </div>

        <div className="telemetry-bar__divider" />

        <div className="telemetry-bar__metric" title="Pause Count (BT_02)">
          <Brain size={11} />
          <span>{metrics?.bt_02_pause_frequency ?? 0} pauses</span>
        </div>

        <div className="telemetry-bar__divider" />

        <div className="telemetry-bar__metric" title="Focus Stability (BT_09)">
          <Eye size={11} />
          <span>{((metrics?.bt_09_focus_stability ?? 1) * 100).toFixed(0)}%</span>
        </div>

        <div className="telemetry-bar__divider" />

        <div className="telemetry-bar__metric" title="Delete-to-Type Ratio (BT_04)">
          <Activity size={11} />
          <span>D/T {(metrics?.bt_04_delete_to_type_ratio ?? 0).toFixed(2)}</span>
        </div>

        <div className="telemetry-bar__divider" />

        <div className="telemetry-bar__metric" title="Paste Count (BT_05)">
          <Clipboard size={11} />
          <span>{metrics?.bt_05_paste_frequency ?? 0} pastes</span>
        </div>

        <div className="telemetry-bar__divider" />

        <div className="telemetry-bar__metric" title="AI Dependency (BT_08)">
          <Zap size={11} />
          <span>AI {((metrics?.bt_08_ai_dependency_score ?? 0) * 100).toFixed(0)}%</span>
        </div>

        <div className="telemetry-bar__divider" />

        <div className="telemetry-bar__metric telemetry-bar__metric--muted" title="Events captured">
          <Activity size={10} />
          <span>{allEventsCount} events</span>
        </div>
      </div>

      {/* Anomaly Flags */}
      {uniqueFlags.length > 0 && (
        <div className="telemetry-bar__flags">
          {uniqueFlags.map((flag, i) => (
            <div
              key={`${flag.flag_id}-${i}`}
              className="telemetry-bar__flag"
              style={{ borderColor: SEVERITY_COLORS[flag.severity] }}
              title={flag.trigger_description}
            >
              <AlertTriangle
                size={10}
                style={{ color: SEVERITY_COLORS[flag.severity] }}
              />
              <span style={{ color: SEVERITY_COLORS[flag.severity] }}>
                {flag.name.replace(/_/g, ' ')}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
