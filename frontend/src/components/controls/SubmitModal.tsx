/**
 * SubmitModal — Session submission confirmation dialog
 * Shows session summary and locks the editor on confirm
 */
import { useCallback, useMemo } from 'react';
import { AlertTriangle, Clock, Bot, Code2, CheckCircle2 } from 'lucide-react';
import { useSessionStore } from '../../stores/sessionStore';
import './SubmitModal.css';

export default function SubmitModal() {
  const submissionState = useSessionStore((s) => s.submission_state);
  const setSubmissionState = useSessionStore((s) => s.setSubmissionState);
  const submitSession = useSessionStore((s) => s.submitSession);
  const timeStarted = useSessionStore((s) => s.time_started);
  const timeLimitMs = useSessionStore((s) => s.time_limit_ms);
  const aiRemaining = useSessionStore((s) => s.ai_requests_remaining);
  const aiTotal = useSessionStore((s) => s.ai_requests_total);
  const currentLOC = useSessionStore((s) => s.current_loc);
  const runHistory = useSessionStore((s) => s.run_history);

  const isOpen = submissionState === 'confirming';

  const timeSpent = useMemo(() => {
    if (!timeStarted) return '0:00';
    const elapsed = Date.now() - new Date(timeStarted).getTime();
    const minutes = Math.floor(elapsed / 60000);
    const seconds = Math.floor((elapsed % 60000) / 1000);
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }, [timeStarted, isOpen]);

  const totalTimeFormatted = useMemo(() => {
    const mins = Math.floor(timeLimitMs / 60000);
    return `${mins} min`;
  }, [timeLimitMs]);

  const handleConfirm = useCallback(() => {
    submitSession();
  }, [submitSession]);

  const handleCancel = useCallback(() => {
    setSubmissionState('idle');
  }, [setSubmissionState]);

  if (!isOpen) return null;

  return (
    <div className="submit-modal__overlay" onClick={handleCancel}>
      <div className="submit-modal" onClick={(e) => e.stopPropagation()}>
        <div className="submit-modal__icon">
          <AlertTriangle size={28} />
        </div>

        <h2 className="submit-modal__title">Submit Your Solution?</h2>
        <p className="submit-modal__subtitle">
          You will not be able to edit your code after submission.
        </p>

        {/* Session Summary */}
        <div className="submit-modal__summary">
          <div className="submit-modal__stat">
            <Clock size={14} />
            <div>
              <span className="submit-modal__stat-value">{timeSpent}</span>
              <span className="submit-modal__stat-label"> / {totalTimeFormatted}</span>
            </div>
          </div>
          <div className="submit-modal__stat">
            <Bot size={14} />
            <div>
              <span className="submit-modal__stat-value">{aiTotal - aiRemaining}</span>
              <span className="submit-modal__stat-label"> AI requests used</span>
            </div>
          </div>
          <div className="submit-modal__stat">
            <Code2 size={14} />
            <div>
              <span className="submit-modal__stat-value">{currentLOC}</span>
              <span className="submit-modal__stat-label"> lines of code</span>
            </div>
          </div>
          <div className="submit-modal__stat">
            <CheckCircle2 size={14} />
            <div>
              <span className="submit-modal__stat-value">{runHistory.length}</span>
              <span className="submit-modal__stat-label"> code runs</span>
            </div>
          </div>
        </div>

        {/* Buttons */}
        <div className="submit-modal__actions">
          <button className="submit-modal__cancel-btn" onClick={handleCancel}>
            Cancel
          </button>
          <button className="submit-modal__confirm-btn" onClick={handleConfirm}>
            Confirm Submission
          </button>
        </div>
      </div>
    </div>
  );
}
