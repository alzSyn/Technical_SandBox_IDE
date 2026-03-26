/**
 * Telemetry Service — Flush pipeline for MOD_04 snapshots
 * Mock WebSocket transport (swap with real FastAPI WebSocket later)
 */
import type { TelemetrySnapshot } from '../types/events';

// ─── Mock WebSocket Class ───────────────────────────────────────────────────

class MockTelemetryWebSocket {
  private url: string;
  private connected: boolean = false;
  private snapshotCount: number = 0;

  constructor(url: string) {
    this.url = url;
    this.connect();
  }

  private connect() {
    // Simulate WebSocket connection
    console.log(`[TelemetryService] Connecting to ${this.url}...`);
    setTimeout(() => {
      this.connected = true;
      console.log('[TelemetryService] ✓ Connected (mock)');
    }, 100);
  }

  send(snapshot: TelemetrySnapshot) {
    this.snapshotCount++;
    if (this.connected) {
      console.log(
        `[TelemetryService] Snapshot #${this.snapshotCount} flushed | ` +
        `Events: ${snapshot.event_count} | ` +
        `Duration: ${Math.round(snapshot.session_duration_ms / 1000)}s | ` +
        `Anomalies: ${snapshot.anomaly_flags.length}`
      );

      // In production, this would be:
      // this.ws.send(JSON.stringify(snapshot));
    } else {
      console.warn('[TelemetryService] Not connected, buffering snapshot');
    }
  }

  disconnect() {
    this.connected = false;
    console.log('[TelemetryService] Disconnected');
  }
}

// ─── Singleton Instance ─────────────────────────────────────────────────────

// Replace this URL with your FastAPI WebSocket endpoint when ready
const TELEMETRY_WS_URL = 'ws://localhost:8000/ws/telemetry';

let wsInstance: MockTelemetryWebSocket | null = null;

function getConnection(): MockTelemetryWebSocket {
  if (!wsInstance) {
    wsInstance = new MockTelemetryWebSocket(TELEMETRY_WS_URL);
  }
  return wsInstance;
}

// ─── Public API ─────────────────────────────────────────────────────────────

export function flushTelemetrySnapshot(snapshot: TelemetrySnapshot): void {
  const ws = getConnection();
  ws.send(snapshot);
}

export function disconnectTelemetry(): void {
  if (wsInstance) {
    wsInstance.disconnect();
    wsInstance = null;
  }
}
