"use client";

import {
  useRef,
  useEffect,
  useCallback,
} from "react";

import Editor, {
  type Monaco,
} from "@monaco-editor/react";

import { TemplateFile } from "../lib/path-to-json";

import {
  configureMonaco,
  defaultEditorOptions,
  getEditorLanguage,
} from "../lib/editor-config";

interface PlaygroundEditorProps {
  activeFile: TemplateFile | undefined;

  content: string;

  onContentChange: (
    value: string
  ) => void;

  suggestion: string | null;

  suggestionLoading: boolean;

  suggestionPosition: {
    line: number;
    column: number;
  } | null;

  onAcceptSuggestion: (
    editor: any,
    monaco: any
  ) => void;

  onRejectSuggestion: (
    editor: any
  ) => void;

  onTriggerSuggestion: (
    type: string,
    editor: any
  ) => void;
}

const PlaygroundEditor = ({
  activeFile,
  content,
  onContentChange,
  suggestion,
  suggestionLoading,
  suggestionPosition,
  onAcceptSuggestion,
  onRejectSuggestion,
  onTriggerSuggestion,
}: PlaygroundEditorProps) => {
  const editorRef = useRef<any>(null);

  const monacoRef =
    useRef<Monaco | null>(null);

  const inlineCompletionProviderRef =
    useRef<any>(null);

  const currentSuggestionRef =
    useRef<{
      text: string;
      position: {
        line: number;
        column: number;
      };
      id: string;
    } | null>(null);

  const isAcceptingSuggestionRef =
    useRef(false);

  const suggestionAcceptedRef =
    useRef(false);

  const suggestionTimeoutRef =
    useRef<NodeJS.Timeout | null>(
      null
    );

  const mountedRef =
    useRef(false);

  const generateSuggestionId =
    () =>
      `suggestion-${Date.now()}-${Math.random()}`;

  const createInlineCompletionProvider =
    useCallback(
      (monaco: Monaco) => {
        return {
          provideInlineCompletions:
            async (
              model: any,
              position: any
            ) => {
              try {
                if (
                  !model ||
                  typeof model.getLineCount !==
                    "function"
                ) {
                  return {
                    items: [],
                  };
                }

                if (
                  isAcceptingSuggestionRef.current ||
                  suggestionAcceptedRef.current
                ) {
                  return {
                    items: [],
                  };
                }

                if (
                  !suggestion ||
                  !suggestionPosition
                ) {
                  return {
                    items: [],
                  };
                }

                const currentLine =
                  position.lineNumber;

                const currentColumn =
                  position.column;

                const isPositionMatch =
                  currentLine ===
                    suggestionPosition.line &&
                  currentColumn >=
                    suggestionPosition.column &&
                  currentColumn <=
                    suggestionPosition.column +
                      2;

                if (!isPositionMatch) {
                  return {
                    items: [],
                  };
                }

                const suggestionId =
                  generateSuggestionId();

                currentSuggestionRef.current =
                  {
                    text: suggestion,
                    position:
                      suggestionPosition,
                    id: suggestionId,
                  };

                const cleanSuggestion =
                  suggestion.replace(
                    /\r/g,
                    ""
                  );

                return {
                  items: [
                    {
                      insertText:
                        cleanSuggestion,

                      range:
                        new monaco.Range(
                          suggestionPosition.line,
                          suggestionPosition.column,
                          suggestionPosition.line,
                          suggestionPosition.column
                        ),

                      kind:
                        monaco.languages
                          .CompletionItemKind
                          .Snippet,

                      label:
                        "AI Suggestion",

                      detail:
                        "AI-generated code suggestion",

                      documentation:
                        "Press Tab to accept",

                      sortText: "0000",

                      filterText: "",

                      insertTextRules:
                        monaco.languages
                          .CompletionItemInsertTextRule
                          .InsertAsSnippet,
                    },
                  ],
                };
              } catch {
                return {
                  items: [],
                };
              }
            },

          freeInlineCompletions:
            () => {},
        };
      },
      [suggestion, suggestionPosition]
    );

  const clearCurrentSuggestion =
    useCallback(() => {
      currentSuggestionRef.current =
        null;

      suggestionAcceptedRef.current =
        false;

      try {
        if (editorRef.current) {
          editorRef.current.trigger(
            "ai",
            "editor.action.inlineSuggest.hide",
            null
          );
        }
      } catch {}
    }, []);

  const acceptCurrentSuggestion =
    useCallback(() => {
      if (
        !editorRef.current ||
        !monacoRef.current ||
        !currentSuggestionRef.current
      ) {
        return false;
      }

      if (
        isAcceptingSuggestionRef.current ||
        suggestionAcceptedRef.current
      ) {
        return false;
      }

      isAcceptingSuggestionRef.current =
        true;

      suggestionAcceptedRef.current =
        true;

      const editor =
        editorRef.current;

      const monaco =
        monacoRef.current;

      const currentSuggestion =
        currentSuggestionRef.current;

      try {
        const cleanSuggestionText =
          currentSuggestion.text.replace(
            /\r/g,
            ""
          );

        const currentPosition =
          editor.getPosition();

        if (!currentPosition) {
          return false;
        }

        const suggestionPos =
          currentSuggestion.position;

        if (
          currentPosition.lineNumber !==
            suggestionPos.line ||
          currentPosition.column <
            suggestionPos.column ||
          currentPosition.column >
            suggestionPos.column + 5
        ) {
          return false;
        }

        const range =
          new monaco.Range(
            suggestionPos.line,
            suggestionPos.column,
            suggestionPos.line,
            suggestionPos.column
          );

        editor.executeEdits(
          "ai-suggestion-accept",
          [
            {
              range,
              text: cleanSuggestionText,
              forceMoveMarkers: true,
            },
          ]
        );

        const lines =
          cleanSuggestionText.split(
            "\n"
          );

        const endLine =
          suggestionPos.line +
          lines.length -
          1;

        const endColumn =
          lines.length === 1
            ? suggestionPos.column +
              cleanSuggestionText.length
            : lines[
                lines.length - 1
              ].length + 1;

        editor.setPosition({
          lineNumber: endLine,
          column: endColumn,
        });

        clearCurrentSuggestion();

        onAcceptSuggestion(
          editor,
          monaco
        );

        return true;
      } catch {
        return false;
      } finally {
        isAcceptingSuggestionRef.current =
          false;

        setTimeout(() => {
          suggestionAcceptedRef.current =
            false;
        }, 1000);
      }
    }, [
      clearCurrentSuggestion,
      onAcceptSuggestion,
    ]);

  const hasActiveSuggestionAtPosition =
    useCallback(() => {
      if (
        !editorRef.current ||
        !currentSuggestionRef.current
      ) {
        return false;
      }

      const position =
        editorRef.current.getPosition();

      if (!position) {
        return false;
      }

      const suggestion =
        currentSuggestionRef.current;

      return (
        position.lineNumber ===
          suggestion.position.line &&
        position.column >=
          suggestion.position.column &&
        position.column <=
          suggestion.position.column +
            2
      );
    }, []);

  useEffect(() => {
    if (
      !mountedRef.current ||
      !editorRef.current ||
      !monacoRef.current
    ) {
      return;
    }

    const editor =
      editorRef.current;

    const monaco =
      monacoRef.current;

    if (
      inlineCompletionProviderRef.current
    ) {
      inlineCompletionProviderRef.current.dispose();

      inlineCompletionProviderRef.current =
        null;
    }

    currentSuggestionRef.current =
      null;

    if (
      suggestion &&
      suggestionPosition
    ) {
      const language =
        getEditorLanguage(
          activeFile?.fileExtension ||
            ""
        );

      const provider =
        createInlineCompletionProvider(
          monaco
        );

      inlineCompletionProviderRef.current =
        monaco.languages.registerInlineCompletionsProvider(
          language,
          provider
        );

      setTimeout(() => {
        try {
          if (
            editor &&
            editor.getModel()
          ) {
            editor.trigger(
              "ai",
              "editor.action.inlineSuggest.trigger",
              null
            );
          }
        } catch {}
      }, 150);
    }

    return () => {
      if (
        inlineCompletionProviderRef.current
      ) {
        inlineCompletionProviderRef.current.dispose();

        inlineCompletionProviderRef.current =
          null;
      }
    };
  }, [
    suggestion,
    suggestionPosition,
    activeFile,
    createInlineCompletionProvider,
  ]);

  const updateEditorLanguage =
    useCallback(() => {
      if (
        !activeFile ||
        !monacoRef.current ||
        !editorRef.current
      ) {
        return;
      }

      const model =
        editorRef.current.getModel();

      if (
        !model ||
        typeof model.getValue !==
          "function"
      ) {
        return;
      }

      const language =
        getEditorLanguage(
          activeFile.fileExtension ||
            ""
        );

      try {
        monacoRef.current.editor.setModelLanguage(
          model,
          language
        );
      } catch (error) {
        console.warn(
          "Failed to set editor language:",
          error
        );
      }
    }, [activeFile]);

  const handleEditorDidMount = (
    editor: any,
    monaco: Monaco
  ) => {
    try {
      editorRef.current = editor;
      monacoRef.current = monaco;
      mountedRef.current = true;

      configureMonaco(monaco);

      editor.updateOptions({
        ...defaultEditorOptions,

        inlineSuggest: {
          enabled: true,
          mode: "prefix",
          suppressSuggestions: false,
        },

        suggest: {
          preview: false,
          showInlineDetails: false,
          insertMode: "replace",
        },

        quickSuggestions: {
          other: true,
          comments: false,
          strings: false,
        },

        cursorSmoothCaretAnimation:
          "on",
      });

      setTimeout(() => {
        try {
          editor.layout();
        } catch {}
      }, 0);

      editor.addCommand(
        monaco.KeyMod.CtrlCmd |
          monaco.KeyCode.Space,
        () => {
          onTriggerSuggestion(
            "completion",
            editor
          );
        }
      );

      editor.addCommand(
        monaco.KeyCode.Tab,
        () => {
          if (
            isAcceptingSuggestionRef.current
          ) {
            return;
          }

          if (
            suggestionAcceptedRef.current
          ) {
            editor.trigger(
              "keyboard",
              "tab",
              null
            );

            return;
          }

          if (
            currentSuggestionRef.current &&
            hasActiveSuggestionAtPosition()
          ) {
            const accepted =
              acceptCurrentSuggestion();

            if (accepted) {
              return;
            }
          }

          editor.trigger(
            "keyboard",
            "tab",
            null
          );
        },
        "editorTextFocus && !editorReadonly"
      );

      editor.addCommand(
        monaco.KeyCode.Escape,
        () => {
          if (
            currentSuggestionRef.current
          ) {
            onRejectSuggestion(
              editor
            );

            clearCurrentSuggestion();
          }
        }
      );

      editor.onDidChangeModelContent(
        () => {
          if (
            suggestionTimeoutRef.current
          ) {
            clearTimeout(
              suggestionTimeoutRef.current
            );
          }

          suggestionTimeoutRef.current =
            setTimeout(() => {
              if (
                !isAcceptingSuggestionRef.current
              ) {
                onTriggerSuggestion(
                  "completion",
                  editor
                );
              }
            }, 1200);
        }
      );

      updateEditorLanguage();
    } catch (error) {
      console.error(
        "Editor mount error:",
        error
      );
    }
  };

  useEffect(() => {
    updateEditorLanguage();
  }, [updateEditorLanguage]);

  useEffect(() => {
    if (!editorRef.current) {
      return;
    }

    const model =
      editorRef.current.getModel();

    if (
      !model ||
      typeof model.getValue !==
        "function"
    ) {
      return;
    }

    const currentValue =
      model.getValue();

    if (
      currentValue !== content &&
      content !== undefined
    ) {
      try {
        model.setValue(content || "");
      } catch {}
    }
  }, [content]);

  useEffect(() => {
    return () => {
      mountedRef.current = false;

      if (
        suggestionTimeoutRef.current
      ) {
        clearTimeout(
          suggestionTimeoutRef.current
        );
      }

      if (
        inlineCompletionProviderRef.current
      ) {
        inlineCompletionProviderRef.current.dispose();

        inlineCompletionProviderRef.current =
          null;
      }
    };
  }, []);

  return (
    <div className="h-full relative overflow-hidden">
      {suggestionLoading && (
        <div className="absolute top-2 right-2 z-10 bg-red-100 dark:bg-red-900 px-2 py-1 rounded text-xs text-red-700 dark:text-red-300 flex items-center gap-1">
          <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
          AI thinking...
        </div>
      )}

      {currentSuggestionRef.current &&
        !suggestionLoading && (
          <div className="absolute top-2 right-2 z-10 bg-green-100 dark:bg-green-900 px-2 py-1 rounded text-xs text-green-700 dark:text-green-300 flex items-center gap-1">
            <div className="w-2 h-2 bg-green-500 rounded-full"></div>
            Press Tab to accept
          </div>
        )}

      <Editor
        height="100%"
        theme="vs-dark"
        value={content || ""}
        path={
          activeFile
            ? `${activeFile.filename}.${activeFile.fileExtension}`
            : "file.txt"
        }
        defaultLanguage="typescript"
        language={
          activeFile
            ? getEditorLanguage(
                activeFile.fileExtension ||
                  ""
              )
            : "plaintext"
        }
        loading={
          <div className="h-full w-full flex items-center justify-center text-sm">
            Loading editor...
          </div>
        }
        onChange={(value) =>
          onContentChange(
            value || ""
          )
        }
        onMount={
          handleEditorDidMount
        }
        options={{
          ...defaultEditorOptions,

          automaticLayout: true,

          minimap: {
            enabled: false,
          },

          fontSize: 14,

          scrollBeyondLastLine: false,

          wordWrap: "on",

          inlineSuggest: {
            enabled: true,
          },

          suggest: {
            preview: false,
          },
        }}
      />
    </div>
  );
};

export { PlaygroundEditor };

export default PlaygroundEditor;