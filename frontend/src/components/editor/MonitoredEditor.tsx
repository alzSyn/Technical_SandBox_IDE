/**
 * MonitoredEditor — Monaco Editor wrapper with full event capture
 * Reference: AI Context PRD Section 2.2
 */
import { useEffect, useRef, useCallback } from 'react';
import Editor, { type OnMount, type OnChange } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import { useEditorEvents } from '../../hooks/useEditorEvents';
import { useSessionStore } from '../../stores/sessionStore';
import './MonitoredEditor.css';

interface MonitoredEditorProps {
  language?: string;
  starterCode?: string;
}

export default function MonitoredEditor({
  language = 'python',
  starterCode = '# Start coding here\n',
}: MonitoredEditorProps) {
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const {
    handleContentChange,
    handleEditorMount,
    handleVisibilityChange,
    handleSave,
  } = useEditorEvents();

  const flushBuffer = useSessionStore((s) => s.flushBuffer);
  const updateCode = useSessionStore((s) => s.updateCode);
  const updateLOC = useSessionStore((s) => s.updateLOC);

  const onMount: OnMount = useCallback(
    (editor, monaco) => {
      editorRef.current = editor;
      handleEditorMount(editor, monaco);
      editor.focus();
      // Initialize store with starter code so Run works on first click
      const initialCode = editor.getValue();
      updateCode(initialCode);
      updateLOC(initialCode.split('\n').length);
    },
    [handleEditorMount, updateCode, updateLOC]
  );

  const onChange: OnChange = useCallback(
    (value, ev) => {
      handleContentChange(value, ev);
    },
    [handleContentChange]
  );

  // Tab blur/focus
  useEffect(() => {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [handleVisibilityChange]);

  // Auto-save every 30s
  useEffect(() => {
    autoSaveTimerRef.current = setInterval(() => {
      if (editorRef.current) {
        handleSave(editorRef.current.getValue());
      }
    }, 30000);
    return () => {
      if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
    };
  }, [handleSave]);

  // Buffer flush every 50ms
  useEffect(() => {
    const flushInterval = setInterval(() => {
      const events = flushBuffer();
      if (events.length > 0) {
        console.log(`[Telemetry] Flushing ${events.length} events`, events);
      }
    }, 50);
    return () => clearInterval(flushInterval);
  }, [flushBuffer]);

  return (
    <div className="monitored-editor">
      <div className="monitored-editor__header">
        <div className="monitored-editor__language-badge">{language}</div>
        <div className="monitored-editor__status">
          <span className="monitored-editor__status-dot" />
          Recording
        </div>
      </div>
      <div className="monitored-editor__body">
        <Editor
          height="100%"
          language={language}
          defaultValue={starterCode}
          theme="vs-dark"
          onMount={onMount}
          onChange={onChange}
          options={{
            fontSize: 14,
            fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
            minimap: { enabled: false },
            lineNumbers: 'on',
            wordWrap: 'on',
            tabSize: 2,
            scrollBeyondLastLine: false,
            smoothScrolling: true,
            cursorBlinking: 'smooth',
            cursorSmoothCaretAnimation: 'on',
            renderLineHighlight: 'gutter',
            padding: { top: 12, bottom: 12 },
            suggest: { showSnippets: false },
            quickSuggestions: false,
            acceptSuggestionOnEnter: 'off',
            parameterHints: { enabled: false },
            autoClosingBrackets: 'always',
            bracketPairColorization: { enabled: true },
          }}
        />
      </div>
    </div>
  );
}
