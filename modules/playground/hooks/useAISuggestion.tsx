"use client";

import { useState, useCallback } from "react";

interface AISuggestionsState {
  suggestion: string | null;
  suggestionLoading: boolean;
  suggestionPosition: {
    line: number;
    column: number;
  } | null;
  decoration: string[];
  isEnabled: boolean;
}

interface UseAISuggestionsReturn
  extends AISuggestionsState {
  toggleEnabled: () => void;

  fetchSuggestion: (
    type: string,
    editor: any
  ) => Promise<void>;

  handleTriggerSuggestion: (
    type: string,
    editor: any,
    activeFile?: any
  ) => Promise<void>;

  acceptSuggestion: (
    editor: any,
    monaco: any
  ) => void;

  handleAcceptSuggestion: (
    editor: any,
    monaco: any
  ) => void;

  rejectSuggestion: (
    editor: any
  ) => void;

  handleRejectSuggestion: (
    editor: any
  ) => void;

  clearSuggestion: (
    editor: any
  ) => void;
}

export const useAISuggestions =
  (): UseAISuggestionsReturn => {
    const [state, setState] =
      useState<AISuggestionsState>({
        suggestion: null,
        suggestionLoading: false,
        suggestionPosition: null,
        decoration: [],
        isEnabled: true,
      });

    const toggleEnabled =
      useCallback(() => {
        setState((prev) => ({
          ...prev,
          isEnabled:
            !prev.isEnabled,
        }));
      }, []);

    const fetchSuggestion =
      useCallback(
        async (
          type: string,
          editor: any
        ) => {
          if (!state.isEnabled) {
            return;
          }

          if (!editor) {
            return;
          }

          const model =
            editor.getModel();

          const cursorPosition =
            editor.getPosition();

          if (
            !model ||
            !cursorPosition
          ) {
            return;
          }

          setState((prev) => ({
            ...prev,
            suggestionLoading: true,
          }));

          try {
            const payload = {
              fileContent:
                model.getValue(),

              cursorLine:
                cursorPosition.lineNumber -
                1,

              cursorColumn:
                cursorPosition.column -
                1,

              suggestionType:
                type,
            };

            const response =
              await fetch(
                "/api/code-completion",
                {
                  method: "POST",

                  headers: {
                    "Content-Type":
                      "application/json",
                  },

                  body: JSON.stringify(
                    payload
                  ),
                }
              );

            if (!response.ok) {
              throw new Error(
                `API responded with status ${response.status}`
              );
            }

            const data =
              await response.json();

            if (data.suggestion) {
              const suggestionText =
                data.suggestion.trim();

              setState((prev) => ({
                ...prev,

                suggestion:
                  suggestionText,

                suggestionPosition:
                  {
                    line:
                      cursorPosition.lineNumber,

                    column:
                      cursorPosition.column,
                  },

                suggestionLoading: false,
              }));
            } else {
              setState((prev) => ({
                ...prev,
                suggestionLoading: false,
              }));
            }
          } catch (error) {
            console.error(
              "Error fetching code suggestion:",
              error
            );

            setState((prev) => ({
              ...prev,
              suggestionLoading: false,
            }));
          }
        },
        [state.isEnabled]
      );

    const handleTriggerSuggestion =
      useCallback(
        async (
          type: string,
          editor: any
        ) => {
          await fetchSuggestion(
            type,
            editor
          );
        },
        [fetchSuggestion]
      );

    // FIXED FUNCTION
    const acceptSuggestion =
      useCallback(
        (
          editor: any,
          monaco: any
        ) => {
          if (
            !editor ||
            !monaco
          ) {
            return;
          }

          if (
            !state.suggestion ||
            !state.suggestionPosition
          ) {
            return;
          }

          const {
            line,
            column,
          } =
            state.suggestionPosition;

          const sanitizedSuggestion =
            state.suggestion.replace(
              /^\d+:\s*/gm,
              ""
            );

          // Execute edits OUTSIDE setState
          editor.executeEdits(
            "ai-suggestion",
            [
              {
                range:
                  new monaco.Range(
                    line,
                    column,
                    line,
                    column
                  ),

                text:
                  sanitizedSuggestion,

                forceMoveMarkers: true,
              },
            ]
          );

          // Clear decorations
          if (
            state.decoration.length >
            0
          ) {
            editor.deltaDecorations(
              state.decoration,
              []
            );
          }

          // Update state AFTER edits
          setState((prev) => ({
            ...prev,
            suggestion: null,
            suggestionPosition:
              null,
            decoration: [],
          }));
        },
        [state]
      );

    const handleAcceptSuggestion =
      useCallback(
        (
          editor: any,
          monaco: any
        ) => {
          acceptSuggestion(
            editor,
            monaco
          );
        },
        [acceptSuggestion]
      );

    const rejectSuggestion =
      useCallback(
        (editor: any) => {
          setState(
            (currentState) => {
              if (
                editor &&
                currentState
                  .decoration
                  .length > 0
              ) {
                editor.deltaDecorations(
                  currentState.decoration,
                  []
                );
              }

              return {
                ...currentState,
                suggestion: null,
                suggestionPosition:
                  null,
                decoration: [],
              };
            }
          );
        },
        []
      );

    const handleRejectSuggestion =
      useCallback(
        (editor: any) => {
          rejectSuggestion(editor);
        },
        [rejectSuggestion]
      );

    const clearSuggestion =
      useCallback(
        (editor: any) => {
          setState(
            (currentState) => {
              if (
                editor &&
                currentState
                  .decoration
                  .length > 0
              ) {
                editor.deltaDecorations(
                  currentState.decoration,
                  []
                );
              }

              return {
                ...currentState,
                suggestion: null,
                suggestionPosition:
                  null,
                decoration: [],
              };
            }
          );
        },
        []
      );

    return {
      ...state,

      toggleEnabled,

      fetchSuggestion,

      handleTriggerSuggestion,

      acceptSuggestion,

      handleAcceptSuggestion,

      rejectSuggestion,

      handleRejectSuggestion,

      clearSuggestion,
    };
  };