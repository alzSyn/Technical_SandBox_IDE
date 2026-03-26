/**
 * AIChat — Sandboxed AI Assistant Chat Panel (MOD_03)
 * Reference: AI Context PRD Section 2.3
 *
 * This is the frontend UI for the AI chat. It:
 *  1. Collects the user's query
 *  2. Injects the current code context (cursor line ± 15 lines)
 *  3. Sends the query + context to the backend (mock for now)
 *  4. Displays the AI response with role-based styling
 *  5. Enforces client-side rate limiting (6/min, 30 total)
 */
import { useState, useRef, useEffect, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  Send,
  Bot,
  User,
  Sparkles,
  AlertTriangle,
  Lightbulb,
  BookOpen,
  Bug,
  Loader2,
} from 'lucide-react';
import { useSessionStore } from '../../stores/sessionStore';
import type { ChatMessage, AIAgentType, AIResponseType } from '../../types/events';
import './AIChat.css';

// ── PRD Constants (Section 2.3) ─────────────────────────────────────────
const MAX_CONTEXT_LINES = 30;
const RATE_LIMIT_PER_MINUTE = 6;
const COOLDOWN_SECONDS = 60;

// ── Mock AI Response Generator (will be replaced by backend API) ────────
function generateMockResponse(query: string): {
  content: string;
  agent_type: AIAgentType;
  response_type: AIResponseType;
  tokens_used: number;
} {
  const q = query.toLowerCase();

  if (q.includes('error') || q.includes('bug') || q.includes('traceback') || q.includes('fail')) {
    return {
      content:
        "Looking at the error, it seems like there's a type mismatch happening. Have you checked what type your variable holds at that specific line? Try adding a `print(type(variable))` right before the failing line to inspect it.",
      agent_type: 'diagnostics',
      response_type: 'error_diagnosis',
      tokens_used: 48,
    };
  }

  if (q.includes('how') || q.includes('what is') || q.includes('explain') || q.includes('why')) {
    return {
      content:
        "A hash map (dictionary in Python) stores key-value pairs with O(1) average lookup time. The key insight is that for each number you visit, you can compute the complement (target - current) and check if you've already seen it. This is a common pattern for reducing O(n²) problems to O(n).",
      agent_type: 'explainer',
      response_type: 'explanation',
      tokens_used: 62,
    };
  }

  return {
    content:
      "Think about what data structure would let you quickly check if you've already seen a particular value. What's the time complexity of looking something up in that structure compared to a list?",
    agent_type: 'hint',
    response_type: 'hint',
    tokens_used: 38,
  };
}

// ── Quick Action Buttons ────────────────────────────────────────────────
const QUICK_ACTIONS = [
  { label: 'Give me a hint', icon: Lightbulb, query: 'Can you give me a hint for this problem?' },
  { label: 'Explain concept', icon: BookOpen, query: 'Can you explain the key concept behind this problem?' },
  { label: 'Debug help', icon: Bug, query: 'I have an error, can you help me debug?' },
];

// ── Agent Badge Component ───────────────────────────────────────────────
function AgentBadge({ type }: { type?: AIAgentType }) {
  const config: Record<AIAgentType, { label: string; className: string }> = {
    hint: { label: 'Hint', className: 'badge--hint' },
    explainer: { label: 'Explainer', className: 'badge--explainer' },
    diagnostics: { label: 'Diagnostics', className: 'badge--diagnostics' },
    supervisor: { label: 'System', className: 'badge--supervisor' },
  };
  if (!type) return null;
  const c = config[type];
  return <span className={`ai-chat__agent-badge ${c.className}`}>{c.label}</span>;
}

// ── Main Component ──────────────────────────────────────────────────────
export default function AIChat() {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Zustand selectors
  const chatMessages = useSessionStore((s) => s.chat_messages);
  const isLoading = useSessionStore((s) => s.is_ai_loading);
  const aiRemaining = useSessionStore((s) => s.ai_requests_remaining);
  const aiTotal = useSessionStore((s) => s.ai_requests_total);
  const cooldownUntil = useSessionStore((s) => s.ai_cooldown_until);
  const requestsThisMinute = useSessionStore((s) => s.ai_requests_this_minute);
  const currentCode = useSessionStore((s) => s.current_code);
  const currentCursorLine = useSessionStore((s) => s.current_cursor_line);
  const language = useSessionStore((s) => s.language);

  const addChatMessage = useSessionStore((s) => s.addChatMessage);
  const setAILoading = useSessionStore((s) => s.setAILoading);
  const decrementAIBudget = useSessionStore((s) => s.decrementAIBudget);
  const pushEvent = useSessionStore((s) => s.pushEvent);
  const setCooldown = useSessionStore((s) => s.setCooldown);
  const incrementMinuteRequests = useSessionStore((s) => s.incrementMinuteRequests);
  const resetMinuteRequests = useSessionStore((s) => s.resetMinuteRequests);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isLoading]);

  // Reset per-minute counter every 60s
  useEffect(() => {
    const interval = setInterval(() => {
      resetMinuteRequests();
    }, 60000);
    return () => clearInterval(interval);
  }, [resetMinuteRequests]);

  // Build context snippet from code around cursor
  const getCodeContext = useCallback((): string => {
    if (!currentCode) return '';
    const lines = currentCode.split('\n');
    const start = Math.max(0, currentCursorLine - Math.floor(MAX_CONTEXT_LINES / 2));
    const end = Math.min(lines.length, start + MAX_CONTEXT_LINES);
    return lines.slice(start, end).join('\n');
  }, [currentCode, currentCursorLine]);

  // Check if sending is allowed
  const isCoolingDown = cooldownUntil !== null && Date.now() < cooldownUntil;
  const isOverBudget = aiRemaining <= 0;
  const isRateLimited = requestsThisMinute >= RATE_LIMIT_PER_MINUTE;
  const canSend = !isLoading && !isOverBudget && !isCoolingDown && !isRateLimited && input.trim().length > 0;

  // Get the status message
  const getStatusMessage = (): string | null => {
    if (isOverBudget) return 'AI budget exhausted. No requests remaining.';
    if (isCoolingDown) return `Rate limited. Please wait...`;
    if (isRateLimited) return `Slow down — max ${RATE_LIMIT_PER_MINUTE} requests per minute.`;
    return null;
  };

  // ── Send Message Handler ──────────────────────────────────────────────
  const handleSend = useCallback(
    async (queryOverride?: string) => {
      const query = queryOverride || input.trim();
      if (!query || isLoading || isOverBudget) return;

      // Rate limit check
      if (requestsThisMinute >= RATE_LIMIT_PER_MINUTE) {
        setCooldown(Date.now() + COOLDOWN_SECONDS * 1000);
        return;
      }

      const codeContext = getCodeContext();

      // 1. Add user message
      const userMsg: ChatMessage = {
        id: uuidv4(),
        role: 'user',
        content: query,
        timestamp: new Date().toISOString(),
        context_snapshot: codeContext
          ? { code_snippet: codeContext, cursor_line: currentCursorLine, language }
          : undefined,
      };
      addChatMessage(userMsg);
      setInput('');

      // 2. Log AI_ASSIST_REQUEST telemetry event
      const contextLines: number[] = [];
      if (currentCode) {
        const start = Math.max(1, currentCursorLine - Math.floor(MAX_CONTEXT_LINES / 2));
        const end = Math.min(currentCode.split('\n').length, start + MAX_CONTEXT_LINES);
        for (let i = start; i <= end; i++) contextLines.push(i);
      }
      pushEvent('AI_ASSIST_REQUEST', 'ai_assist', {
        query,
        context_lines: contextLines,
      });

      // 3. Show loading
      setAILoading(true);

      // 4. Simulate API delay then generate mock response
      await new Promise((resolve) => setTimeout(resolve, 800 + Math.random() * 1200));

      const mockResponse = generateMockResponse(query);

      const assistantMsg: ChatMessage = {
        id: uuidv4(),
        role: 'assistant',
        content: mockResponse.content,
        timestamp: new Date().toISOString(),
        agent_type: mockResponse.agent_type,
        response_type: mockResponse.response_type,
        tokens_used: mockResponse.tokens_used,
      };

      addChatMessage(assistantMsg);
      setAILoading(false);
      decrementAIBudget();
      incrementMinuteRequests();

      // 5. Log AI_ASSIST_RESPONSE telemetry event
      pushEvent('AI_ASSIST_RESPONSE', 'ai_assist', {
        response_id: assistantMsg.id,
        tokens_used: mockResponse.tokens_used,
      });
    },
    [
      input, isLoading, isOverBudget, requestsThisMinute,
      getCodeContext, currentCursorLine, language, currentCode,
      addChatMessage, setAILoading, decrementAIBudget,
      incrementMinuteRequests, pushEvent, setCooldown,
    ]
  );

  // Handle Enter to send, Shift+Enter for newline
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSend) handleSend();
    }
  };

  const statusMessage = getStatusMessage();

  return (
    <div className="ai-chat">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <div className="ai-chat__header">
        <div className="ai-chat__header-left">
          <Sparkles size={14} />
          <span>AI Assistant</span>
        </div>
        <div className="ai-chat__header-right">
          <span className={`ai-chat__budget ${aiRemaining <= 5 ? 'ai-chat__budget--low' : ''}`}>
            {aiRemaining}/{aiTotal}
          </span>
        </div>
      </div>

      {/* ── Messages Area ────────────────────────────────────────────────── */}
      <div className="ai-chat__messages">
        {chatMessages.length === 0 && (
          <div className="ai-chat__empty">
            <Bot size={36} className="ai-chat__empty-icon" />
            <p className="ai-chat__empty-title">Need help?</p>
            <p className="ai-chat__empty-subtitle">
              Ask for hints, concept explanations, or debugging help.
              <br />
              <em>I won't write the code for you!</em>
            </p>
            <div className="ai-chat__quick-actions">
              {QUICK_ACTIONS.map((action) => (
                <button
                  key={action.label}
                  className="ai-chat__quick-btn"
                  onClick={() => handleSend(action.query)}
                  disabled={isOverBudget || isLoading}
                >
                  <action.icon size={13} />
                  {action.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {chatMessages.map((msg) => (
          <div
            key={msg.id}
            className={`ai-chat__message ai-chat__message--${msg.role}`}
          >
            <div className="ai-chat__message-avatar">
              {msg.role === 'user' ? <User size={14} /> : <Bot size={14} />}
            </div>
            <div className="ai-chat__message-body">
              <div className="ai-chat__message-meta">
                <span className="ai-chat__message-role">
                  {msg.role === 'user' ? 'You' : 'AI'}
                </span>
                <AgentBadge type={msg.agent_type} />
                {msg.tokens_used && (
                  <span className="ai-chat__message-tokens">
                    {msg.tokens_used} tokens
                  </span>
                )}
              </div>
              <div className="ai-chat__message-content">{msg.content}</div>
              {msg.context_snapshot && (
                <div className="ai-chat__context-tag">
                  📎 Code context from line {msg.context_snapshot.cursor_line}
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="ai-chat__message ai-chat__message--assistant ai-chat__message--loading">
            <div className="ai-chat__message-avatar">
              <Bot size={14} />
            </div>
            <div className="ai-chat__message-body">
              <div className="ai-chat__loading-indicator">
                <Loader2 size={14} className="ai-chat__spinner" />
                <span>Thinking...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ── Status Bar ───────────────────────────────────────────────────── */}
      {statusMessage && (
        <div className="ai-chat__status">
          <AlertTriangle size={12} />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* ── Input Area ───────────────────────────────────────────────────── */}
      <div className="ai-chat__input-area">
        <textarea
          ref={inputRef}
          className="ai-chat__input"
          placeholder={isOverBudget ? 'No AI requests remaining...' : 'Ask a question...'}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isOverBudget || isCoolingDown}
          rows={1}
        />
        <button
          className="ai-chat__send-btn"
          onClick={() => handleSend()}
          disabled={!canSend}
          title="Send message"
        >
          <Send size={16} />
        </button>
      </div>
    </div>
  );
}
