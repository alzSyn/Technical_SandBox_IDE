/**
 * ExecutionControls — Run Code & Submit buttons
 * Placed inside the editor header bar
 */
import { useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Play, Loader2 } from 'lucide-react';
import { useSessionStore } from '../../stores/sessionStore';
import type { CodeRunResult } from '../../types/events';
import './ExecutionControls.css';

// ── Mock Code Execution (will be replaced by Docker sandbox API) ────────
function mockExecuteCode(code: string, language: string): Promise<CodeRunResult> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const hasError = code.includes('raise') || code.includes('throw');
      const hasPass = code.includes('pass\n') && code.trim().endsWith('pass');

      if (hasPass) {
        // Stub function — returns None
        resolve({
          run_id: uuidv4(),
          timestamp: new Date().toISOString(),
          status: 'success',
          stdout: 'None\nNone\nNone\n',
          stderr: '',
          exit_code: 0,
          execution_time_ms: 12,
          memory_usage_mb: 3.2,
          test_results: [
            { id: 1, input: 'nums=[2,7,11,15], target=9', expected_output: '[0, 1]', actual_output: 'None', passed: false, is_hidden: false },
            { id: 2, input: 'nums=[3,2,4], target=6', expected_output: '[1, 2]', actual_output: 'None', passed: false, is_hidden: false },
            { id: 3, input: 'nums=[3,3], target=6', expected_output: '[0, 1]', actual_output: 'None', passed: false, is_hidden: false },
            { id: 4, input: 'Hidden test case', expected_output: 'Hidden', actual_output: 'Hidden', passed: false, is_hidden: true },
          ],
          tests_passed: 0,
          tests_total: 4,
        });
      } else if (hasError) {
        resolve({
          run_id: uuidv4(),
          timestamp: new Date().toISOString(),
          status: 'error',
          stdout: '',
          stderr: 'Traceback (most recent call last):\n  File "solution.py", line 3, in <module>\n    raise Exception("Test error")\nException: Test error',
          exit_code: 1,
          execution_time_ms: 8,
          memory_usage_mb: 2.8,
          test_results: [],
          tests_passed: 0,
          tests_total: 0,
        });
      } else {
        // Assume some output
        resolve({
          run_id: uuidv4(),
          timestamp: new Date().toISOString(),
          status: 'success',
          stdout: '[0, 1]\n[1, 2]\n[0, 1]\n',
          stderr: '',
          exit_code: 0,
          execution_time_ms: 24,
          memory_usage_mb: 4.1,
          test_results: [
            { id: 1, input: 'nums=[2,7,11,15], target=9', expected_output: '[0, 1]', actual_output: '[0, 1]', passed: true, is_hidden: false },
            { id: 2, input: 'nums=[3,2,4], target=6', expected_output: '[1, 2]', actual_output: '[1, 2]', passed: true, is_hidden: false },
            { id: 3, input: 'nums=[3,3], target=6', expected_output: '[0, 1]', actual_output: '[0, 1]', passed: true, is_hidden: false },
            { id: 4, input: 'Hidden test case', expected_output: 'Hidden', actual_output: 'Hidden', passed: true, is_hidden: true },
          ],
          tests_passed: 4,
          tests_total: 4,
        });
      }
    }, 1000 + Math.random() * 1500);
  });
}

export default function ExecutionControls() {
  const currentCode = useSessionStore((s) => s.current_code);
  const language = useSessionStore((s) => s.language);
  const isRunning = useSessionStore((s) => s.is_running);
  const submissionState = useSessionStore((s) => s.submission_state);
  const setRunning = useSessionStore((s) => s.setRunning);
  const setRunOutput = useSessionStore((s) => s.setRunOutput);
  const setActiveTab = useSessionStore((s) => s.setActiveTab);
  const pushEvent = useSessionStore((s) => s.pushEvent);
  const setSubmissionState = useSessionStore((s) => s.setSubmissionState);

  const isSubmitted = submissionState === 'submitted';

  const handleRunCode = useCallback(async () => {
    if (isRunning || isSubmitted || !currentCode) return;

    // Fire CODE_RUN telemetry event
    const encoder = new TextEncoder();
    const data = encoder.encode(currentCode);
    let hash = 0;
    for (let i = 0; i < data.length; i++) {
      hash = (hash * 31 + data[i]) | 0;
    }
    const snapshot_hash = Math.abs(hash).toString(16).padStart(8, '0');

    pushEvent('CODE_RUN', 'editor', {
      trigger: 'manual' as const,
      snapshot_hash,
    });

    // Switch to terminal tab and start running
    setActiveTab('terminal');
    setRunning(true);

    try {
      const result = await mockExecuteCode(currentCode, language);
      setRunOutput(result);
    } finally {
      setRunning(false);
    }
  }, [currentCode, language, isRunning, isSubmitted, pushEvent, setRunning, setRunOutput, setActiveTab]);

  const handleSubmit = useCallback(() => {
    if (isSubmitted) return;
    setSubmissionState('confirming');
  }, [isSubmitted, setSubmissionState]);

  return (
    <div className="exec-controls">
      <button
        className="exec-controls__run-btn"
        onClick={handleRunCode}
        disabled={isRunning || isSubmitted}
        title="Run code (Ctrl+Enter)"
      >
        {isRunning ? (
          <>
            <Loader2 size={14} className="exec-controls__spinner" />
            Running...
          </>
        ) : (
          <>
            <Play size={14} />
            Run
          </>
        )}
      </button>

      <button
        className="exec-controls__submit-btn"
        onClick={handleSubmit}
        disabled={isSubmitted}
      >
        {isSubmitted ? 'Submitted' : 'Submit'}
      </button>
    </div>
  );
}
