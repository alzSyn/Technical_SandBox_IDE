/**
 * App.tsx — Main Assessment Sandbox Layout
 * Split-pane workspace: Editor (left) + Tabbed Panel (right)
 * MOD_02 + MOD_03 + MOD_04 + Execution Controls integrated
 */
import { useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import MonitoredEditor from './components/editor/MonitoredEditor';
import Timer from './components/timer/Timer';
import AIChat from './components/chat/AIChat';
import TerminalPanel from './components/terminal/Terminal';
import ExecutionControls from './components/controls/ExecutionControls';
import SubmitModal from './components/controls/SubmitModal';
import TelemetryBar from './components/telemetry/TelemetryBar';
import { useTelemetryEngine } from './hooks/useTelemetryEngine';
import { useSessionStore } from './stores/sessionStore';
import { Code2, FileText, Sparkles, Terminal } from 'lucide-react';
import type { RightPanelTab } from './types/events';
import './App.css';

// ── Mock challenge (will come from API later) ───────────────────────────
const MOCK_CHALLENGE = {
  title: 'Two Sum',
  description: `Given an array of integers \`nums\` and an integer \`target\`, return the indices of the two numbers that add up to \`target\`.

You may assume that each input would have **exactly one solution**, and you may not use the same element twice.

**Example:**
\`\`\`
Input: nums = [2, 7, 11, 15], target = 9
Output: [0, 1]
Explanation: nums[0] + nums[1] = 2 + 7 = 9
\`\`\`

**Constraints:**
- 2 ≤ nums.length ≤ 10⁴
- -10⁹ ≤ nums[i] ≤ 10⁹
- Only one valid answer exists.`,
  language: 'python',
  starterCode: `def two_sum(nums: list[int], target: int) -> list[int]:
    # Your solution here
    pass


# --- Test Cases (visible) ---
print(two_sum([2, 7, 11, 15], 9))   # Expected: [0, 1]
print(two_sum([3, 2, 4], 6))         # Expected: [1, 2]
print(two_sum([3, 3], 6))            # Expected: [0, 1]
`,
  timeLimitMs: 2700000,
  aiRequestsTotal: 30,
};

// Tab config
const TABS: { id: RightPanelTab; label: string; icon: typeof FileText }[] = [
  { id: 'challenge', label: 'Challenge', icon: FileText },
  { id: 'ai', label: 'AI Assistant', icon: Sparkles },
  { id: 'terminal', label: 'Terminal', icon: Terminal },
];

function App() {
  const initSession = useSessionStore((s) => s.initSession);
  const activeTab = useSessionStore((s) => s.active_tab);
  const setActiveTab = useSessionStore((s) => s.setActiveTab);
  const submissionState = useSessionStore((s) => s.submission_state);
  const isSubmitted = submissionState === 'submitted';

  // Mount MOD_04 telemetry computation engine
  useTelemetryEngine();

  useEffect(() => {
    initSession({
      session_id: uuidv4(),
      candidate_id: uuidv4(),
      challenge_title: MOCK_CHALLENGE.title,
      challenge_description: MOCK_CHALLENGE.description,
      language: MOCK_CHALLENGE.language,
      time_limit_ms: MOCK_CHALLENGE.timeLimitMs,
      ai_requests_total: MOCK_CHALLENGE.aiRequestsTotal,
    });
  }, [initSession]);

  return (
    <div className={`app ${isSubmitted ? 'app--submitted' : ''}`}>
      {/* ── Top Bar ───────────────────────────────────────────────────────── */}
      <header className="app__header">
        <div className="app__header-left">
          <div className="app__logo">
            <Code2 size={20} />
            <span>Assessment Sandbox</span>
          </div>
          <div className="app__challenge-badge">{MOCK_CHALLENGE.title}</div>
        </div>
        <div className="app__header-center">
          <Timer
            timeLimitMs={MOCK_CHALLENGE.timeLimitMs}
            onTimeUp={() => console.log('Time is up!')}
          />
        </div>
        <div className="app__header-right">
          <ExecutionControls />
        </div>
      </header>

      {/* ── Telemetry Bar (MOD_04) ────────────────────────────────────────── */}
      <TelemetryBar />

      {/* Submitted Banner */}
      {isSubmitted && (
        <div className="app__submitted-banner">
          ✅ Your solution has been submitted. Thank you!
        </div>
      )}

      {/* ── Main Content ─────────────────────────────────────────────────── */}
      <main className="app__main">
        {/* Left: Code Editor */}
        <section className="app__panel app__panel--editor">
          <MonitoredEditor
            language={MOCK_CHALLENGE.language}
            starterCode={MOCK_CHALLENGE.starterCode}
          />
        </section>

        {/* Right: Tabbed Panel */}
        <aside className="app__panel app__panel--sidebar">
          {/* Tab Navigation */}
          <div className="app__tabs">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                className={`app__tab ${activeTab === tab.id ? 'app__tab--active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <tab.icon size={13} />
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="app__tab-content">
            {activeTab === 'challenge' && (
              <div className="app__card app__card--challenge">
                <div className="app__card-body app__challenge-text">
                  <h2>{MOCK_CHALLENGE.title}</h2>
                  <pre>{MOCK_CHALLENGE.description}</pre>
                </div>
              </div>
            )}

            {activeTab === 'ai' && <AIChat />}

            {activeTab === 'terminal' && <TerminalPanel />}
          </div>
        </aside>
      </main>

      {/* Submit Modal Overlay */}
      <SubmitModal />
    </div>
  );
}

export default App;
