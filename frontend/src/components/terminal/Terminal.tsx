/**
 * Terminal — Code execution output display
 * Shows stdout, stderr, test results, execution metrics
 */
import { useRef, useEffect } from 'react';
import { Terminal as TermIcon, Trash2, CheckCircle2, XCircle, Clock, Cpu, Loader2 } from 'lucide-react';
import { useSessionStore } from '../../stores/sessionStore';
import './Terminal.css';

export default function TerminalPanel() {
  const runOutput = useSessionStore((s) => s.run_output);
  const isRunning = useSessionStore((s) => s.is_running);
  const runHistory = useSessionStore((s) => s.run_history);
  const clearRunOutput = useSessionStore((s) => s.clearRunOutput);
  const outputEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    outputEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [runOutput, isRunning]);

  return (
    <div className="terminal">
      <div className="terminal__header">
        <div className="terminal__header-left">
          <TermIcon size={14} />
          <span>Terminal</span>
          {runHistory.length > 0 && (
            <span className="terminal__run-count">Run #{runHistory.length}</span>
          )}
        </div>
        <div className="terminal__header-right">
          {runOutput && (
            <>
              <span className="terminal__metric">
                <Clock size={11} />
                {runOutput.execution_time_ms}ms
              </span>
              <span className="terminal__metric">
                <Cpu size={11} />
                {runOutput.memory_usage_mb.toFixed(1)}MB
              </span>
            </>
          )}
          <button
            className="terminal__clear-btn"
            onClick={clearRunOutput}
            title="Clear output"
            disabled={!runOutput}
          >
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      <div className="terminal__body">
        {/* Empty State */}
        {!runOutput && !isRunning && (
          <div className="terminal__empty">
            <TermIcon size={28} className="terminal__empty-icon" />
            <p>Run your code to see output here.</p>
            <p className="terminal__empty-hint">
              Press the <kbd>▶ Run</kbd> button or <kbd>Ctrl+Enter</kbd>
            </p>
          </div>
        )}

        {/* Loading State */}
        {isRunning && (
          <div className="terminal__loading">
            <Loader2 size={16} className="terminal__spinner" />
            <span>Running code in sandbox...</span>
          </div>
        )}

        {/* Output */}
        {runOutput && !isRunning && (
          <>
            {/* Status Banner */}
            <div className={`terminal__status-banner terminal__status-banner--${runOutput.status}`}>
              {runOutput.status === 'success' && <CheckCircle2 size={14} />}
              {runOutput.status === 'error' && <XCircle size={14} />}
              {runOutput.status === 'timeout' && <Clock size={14} />}
              <span>
                {runOutput.status === 'success' && `Completed (exit code ${runOutput.exit_code})`}
                {runOutput.status === 'error' && `Error (exit code ${runOutput.exit_code})`}
                {runOutput.status === 'timeout' && 'Execution timed out'}
              </span>
            </div>

            {/* Stdout */}
            {runOutput.stdout && (
              <div className="terminal__section">
                <div className="terminal__section-label">stdout</div>
                <pre className="terminal__output">{runOutput.stdout}</pre>
              </div>
            )}

            {/* Stderr */}
            {runOutput.stderr && (
              <div className="terminal__section">
                <div className="terminal__section-label terminal__section-label--error">stderr</div>
                <pre className="terminal__output terminal__output--error">{runOutput.stderr}</pre>
              </div>
            )}

            {/* Test Results */}
            {runOutput.test_results.length > 0 && (
              <div className="terminal__section">
                <div className="terminal__section-label">
                  Test Results ({runOutput.tests_passed}/{runOutput.tests_total} passed)
                </div>
                <div className="terminal__tests">
                  {runOutput.test_results.map((test) => (
                    <div
                      key={test.id}
                      className={`terminal__test ${test.passed ? 'terminal__test--pass' : 'terminal__test--fail'}`}
                    >
                      <div className="terminal__test-header">
                        {test.passed ? (
                          <CheckCircle2 size={13} className="terminal__test-icon--pass" />
                        ) : (
                          <XCircle size={13} className="terminal__test-icon--fail" />
                        )}
                        <span>Test #{test.id}</span>
                        {test.is_hidden && <span className="terminal__test-hidden">Hidden</span>}
                      </div>
                      {!test.is_hidden && (
                        <div className="terminal__test-details">
                          <div className="terminal__test-row">
                            <span className="terminal__test-label">Input:</span>
                            <code>{test.input}</code>
                          </div>
                          <div className="terminal__test-row">
                            <span className="terminal__test-label">Expected:</span>
                            <code>{test.expected_output}</code>
                          </div>
                          <div className="terminal__test-row">
                            <span className="terminal__test-label">Got:</span>
                            <code className={test.passed ? '' : 'terminal__test-mismatch'}>
                              {test.actual_output}
                            </code>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div ref={outputEndRef} />
      </div>
    </div>
  );
}
