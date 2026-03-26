/**
 * Timer component — Countdown clock for the assessment session
 */
import { useState, useEffect, useRef } from 'react';
import { Clock } from 'lucide-react';
import './Timer.css';

interface TimerProps {
  timeLimitMs: number;
  onTimeUp?: () => void;
}

function formatTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function Timer({ timeLimitMs, onTimeUp }: TimerProps) {
  const [remainingMs, setRemainingMs] = useState(timeLimitMs);
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;

  useEffect(() => {
    const interval = setInterval(() => {
      setRemainingMs((prev) => {
        const next = prev - 1000;
        if (next <= 0) {
          clearInterval(interval);
          onTimeUpRef.current?.();
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timeLimitMs]);

  const percentage = (remainingMs / timeLimitMs) * 100;
  const isLow = percentage < 20;
  const isCritical = percentage < 10;

  return (
    <div className={`timer ${isLow ? 'timer--low' : ''} ${isCritical ? 'timer--critical' : ''}`}>
      <Clock size={14} className="timer__icon" />
      <span className="timer__value">{formatTime(remainingMs)}</span>
    </div>
  );
}
