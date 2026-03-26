/**
 * useEditorEvents — Custom hook for capturing Monaco editor events
 * Reference: AI Context PRD Section 2.2
 */
import { useCallback, useRef } from 'react';
import type * as MonacoTypes from 'monaco-editor';
import { useSessionStore } from '../stores/sessionStore';
import type { CursorPosition } from '../types/events';

const monacoPosToCursor = (pos: MonacoTypes.IPosition): CursorPosition => ({
  line: pos.lineNumber,
  column: pos.column,
});

export function useEditorEvents() {
  const pushEvent = useSessionStore((s) => s.pushEvent);
  const updateLOC = useSessionStore((s) => s.updateLOC);
  const updateCode = useSessionStore((s) => s.updateCode);
  const updateCursorLine = useSessionStore((s) => s.updateCursorLine);

  const prevCursorRef = useRef<CursorPosition>({ line: 1, column: 1 });
  const lastChangeTimestampRef = useRef<number>(0);

  // ── Content Change Handler ──────────────────────────────────────────────
  const handleContentChange = useCallback(
    (
      value: string | undefined,
      changes: MonacoTypes.editor.IModelContentChangedEvent
    ) => {
      const now = Date.now();

      for (const change of changes.changes) {
        const rangeStart: CursorPosition = {
          line: change.range.startLineNumber,
          column: change.range.startColumn,
        };
        const rangeEnd: CursorPosition = {
          line: change.range.endLineNumber,
          column: change.range.endColumn,
        };

        const insertedText = change.text;
        const deletedLength = change.rangeLength;

        if (deletedLength > 0 && insertedText.length === 0) {
          pushEvent('DELETE', 'editor', {
            range: { start: rangeStart, end: rangeEnd },
            deleted_text: '',
          });
        } else if (insertedText.length > 5) {
          pushEvent('PASTE', 'editor', {
            content: insertedText,
            source: 'clipboard' as const,
            length: insertedText.length,
            cursor_pos: rangeStart,
          });
          if (insertedText.length > 50) {
            console.warn(`[Telemetry] Large paste detected: ${insertedText.length} chars`);
          }
        } else if (insertedText.length > 0) {
          pushEvent('KEYSTROKE', 'editor', {
            key: insertedText,
            cursor_pos: rangeStart,
          });
        }
      }

      lastChangeTimestampRef.current = now;

      if (value !== undefined) {
        const loc = value.split('\n').length;
        updateLOC(loc);
        updateCode(value);
      }
    },
    [pushEvent, updateLOC, updateCode]
  );

  // ── Cursor Position Change ────────────────────────────────────────────
  const handleCursorChange = useCallback(
    (e: MonacoTypes.editor.ICursorPositionChangedEvent) => {
      const newPos = monacoPosToCursor(e.position);
      const prevPos = prevCursorRef.current;

      if (newPos.line !== prevPos.line || newPos.column !== prevPos.column) {
        pushEvent('CURSOR_MOVE', 'editor', {
          from: { ...prevPos },
          to: newPos,
        });
        prevCursorRef.current = newPos;
        updateCursorLine(newPos.line);
      }
    },
    [pushEvent, updateCursorLine]
  );

  // ── Selection Change ──────────────────────────────────────────────────
  const handleSelectionChange = useCallback(
    (e: MonacoTypes.editor.ICursorSelectionChangedEvent) => {
      const sel = e.selection;
      if (
        sel.startLineNumber !== sel.endLineNumber ||
        sel.startColumn !== sel.endColumn
      ) {
        pushEvent('SELECTION', 'editor', {
          range: {
            start: { line: sel.startLineNumber, column: sel.startColumn },
            end: { line: sel.endLineNumber, column: sel.endColumn },
          },
        });
      }
    },
    [pushEvent]
  );

  // ── Tab Visibility ───────────────────────────────────────────────────
  const blurTimestampRef = useRef<number | null>(null);

  const handleVisibilityChange = useCallback(() => {
    if (document.hidden) {
      blurTimestampRef.current = Date.now();
      pushEvent('TAB_BLUR', 'navigation', { duration_ms: null });
    } else {
      const blurDuration = blurTimestampRef.current
        ? Date.now() - blurTimestampRef.current
        : null;
      pushEvent('TAB_FOCUS', 'navigation', {});
      if (blurDuration && blurDuration > 10000) {
        console.warn(`[Telemetry] Extended tab blur: ${(blurDuration / 1000).toFixed(1)}s`);
      }
    }
  }, [pushEvent]);

  // ── File Save ─────────────────────────────────────────────────────────
  const handleSave = useCallback(
    (code: string) => {
      const encoder = new TextEncoder();
      const data = encoder.encode(code);
      let hash = 0;
      for (let i = 0; i < data.length; i++) {
        hash = (hash * 31 + data[i]) | 0;
      }
      const snapshot_hash = Math.abs(hash).toString(16).padStart(8, '0');

      pushEvent('FILE_SAVE', 'editor', {
        snapshot_hash,
        lines_of_code: code.split('\n').length,
        code_content: code,
      });
    },
    [pushEvent]
  );

  // ── Mount Handler ────────────────────────────────────────────────────
  const handleEditorMount = useCallback(
    (
      editor: MonacoTypes.editor.IStandaloneCodeEditor,
      monacoInstance?: typeof MonacoTypes
    ) => {
      editor.onDidChangeCursorPosition(handleCursorChange);
      editor.onDidChangeCursorSelection(handleSelectionChange);

      if (monacoInstance) {
        editor.addCommand(
          monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyS,
          () => {
            const code = editor.getValue();
            handleSave(code);
          }
        );
      }
    },
    [handleCursorChange, handleSelectionChange, handleSave]
  );

  return {
    handleContentChange,
    handleEditorMount,
    handleVisibilityChange,
    handleSave,
  };
}
