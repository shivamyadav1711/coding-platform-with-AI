"use client";

import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from "react";

import "xterm/css/xterm.css";

import { Terminal } from "xterm";
import { FitAddon } from "xterm-addon-fit";
import { SearchAddon } from "xterm-addon-search";
import { WebLinksAddon } from "xterm-addon-web-links";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  Search,
  Copy,
  Trash2,
  Download,
} from "lucide-react";

import { cn } from "@/lib/utils";

interface TerminalProps {
  className?: string;
  theme?: "dark" | "light";
  webContainerInstance?: any;
}

export interface TerminalRef {
  writeToTerminal: (data: string) => void;
  clearTerminal: () => void;
  focusTerminal: () => void;
}

const TerminalComponent = forwardRef<
  TerminalRef,
  TerminalProps
>(
  (
    {
      className,
      theme = "dark",
      webContainerInstance,
    },
    ref
  ) => {
    const terminalRef =
      useRef<HTMLDivElement>(null);

    const termRef =
      useRef<Terminal | null>(null);

    const fitAddonRef =
      useRef<FitAddon | null>(null);

    const searchAddonRef =
      useRef<SearchAddon | null>(null);

    const shellProcessRef =
      useRef<any>(null);

    const writerRef =
      useRef<any>(null);

    const disposeRef =
      useRef<any>(null);

    const initializedRef =
      useRef(false);

    const connectedRef =
      useRef(false);

    const [isConnected, setIsConnected] =
      useState(false);

    const [searchTerm, setSearchTerm] =
      useState("");

    const [showSearch, setShowSearch] =
      useState(false);

    const terminalThemes = {
      dark: {
        background: "#09090B",
        foreground: "#FAFAFA",
        cursor: "#FAFAFA",
        selection: "#27272A",
      },

      light: {
        background: "#FFFFFF",
        foreground: "#18181B",
        cursor: "#18181B",
        selection: "#E4E4E7",
      },
    };

    const focusTerminal =
      useCallback(() => {
        try {
          termRef.current?.focus();
        } catch {}
      }, []);

    const fitTerminal =
      useCallback(() => {
        try {
          if (
            !fitAddonRef.current ||
            !terminalRef.current
          ) {
            return;
          }

          const el =
            terminalRef.current;

          if (
            el.offsetWidth === 0 ||
            el.offsetHeight === 0
          ) {
            return;
          }

          fitAddonRef.current.fit();
        } catch (err) {
          console.error(
            "Fit error:",
            err
          );
        }
      }, []);

    const clearTerminal =
      useCallback(() => {
        if (!termRef.current)
          return;

        termRef.current.clear();

        termRef.current.writeln(
          "🚀 WebContainer Terminal"
        );
      }, []);

    useImperativeHandle(ref, () => ({
      writeToTerminal: (
        data: string
      ) => {
        termRef.current?.write(data);
      },

      clearTerminal,

      focusTerminal,
    }));

    useEffect(() => {
      if (
        initializedRef.current
      )
        return;

      if (!terminalRef.current)
        return;

      initializedRef.current =
        true;

      const terminal =
        new Terminal({
          cursorBlink: true,
          convertEol: true,
          fontSize: 14,
          lineHeight: 1.2,
          scrollback: 1000,

          theme:
            terminalThemes[
              theme
            ],
        });

      const fitAddon =
        new FitAddon();

      const searchAddon =
        new SearchAddon();

      const webLinksAddon =
        new WebLinksAddon();

      terminal.loadAddon(
        fitAddon
      );

      terminal.loadAddon(
        searchAddon
      );

      terminal.loadAddon(
        webLinksAddon
      );

      termRef.current =
        terminal;

      fitAddonRef.current =
        fitAddon;

      searchAddonRef.current =
        searchAddon;

      terminal.open(
        terminalRef.current
      );

      const initTimeout =
        setTimeout(() => {
          fitTerminal();

          terminal.focus();

          terminal.writeln(
            "🚀 WebContainer Terminal"
          );

          terminal.writeln(
            "Ready for input..."
          );
        }, 300);

      const handleResize =
        () => {
          setTimeout(() => {
            fitTerminal();
          }, 100);
        };

      window.addEventListener(
        "resize",
        handleResize
      );

      return () => {
        clearTimeout(
          initTimeout
        );

        window.removeEventListener(
          "resize",
          handleResize
        );

        disposeRef.current?.dispose?.();

        writerRef.current?.releaseLock?.();

        shellProcessRef.current?.kill?.();

        terminal.dispose();

        termRef.current = null;

        initializedRef.current =
          false;

        connectedRef.current =
          false;
      };
    }, [fitTerminal, theme]);

    useEffect(() => {
      if (
        !webContainerInstance
      )
        return;

      if (
        !termRef.current
      )
        return;

      if (
        connectedRef.current
      )
        return;

      connectedRef.current =
        true;

      const connect =
        async () => {
          try {
            const shell =
              await webContainerInstance.spawn(
                "jsh",
                [],
                {
                  terminal: {
                    cols:
                      termRef.current
                        ?.cols || 80,

                    rows:
                      termRef.current
                        ?.rows || 24,
                  },
                }
              );

            shellProcessRef.current =
              shell;

            shell.output.pipeTo(
              new WritableStream({
                write(data) {
                  termRef.current?.write(
                    data
                  );
                },
              })
            );

            const writer =
              shell.input.getWriter();

            writerRef.current =
              writer;

            disposeRef.current =
              termRef.current.onData(
                (data) => {
                  try {
                    writer.write(data);
                  } catch (err) {
                    console.error(err);
                  }
                }
              );

            setIsConnected(true);

            setTimeout(() => {
              fitTerminal();
            }, 200);

            termRef.current?.writeln(
              "\r\n✅ Connected to WebContainer"
            );

            termRef.current?.writeln(
              "Ready to execute commands"
            );

            focusTerminal();
          } catch (err) {
            console.error(
              "WebContainer connection failed",
              err
            );

            connectedRef.current =
              false;
          }
        };

      connect();
    }, [
      webContainerInstance,
      focusTerminal,
      fitTerminal,
    ]);

    const copyTerminalContent =
      async () => {
        try {
          const content =
            termRef.current?.getSelection();

          if (!content)
            return;

          await navigator.clipboard.writeText(
            content
          );
        } catch {}
      };

    const downloadTerminalLog =
      () => {
        if (!termRef.current)
          return;

        const buffer =
          termRef.current.buffer
            .active;

        let content = "";

        for (
          let i = 0;
          i < buffer.length;
          i++
        ) {
          const line =
            buffer.getLine(i);

          if (line) {
            content +=
              line.translateToString(
                true
              ) + "\n";
          }
        }

        const blob =
          new Blob([content], {
            type: "text/plain",
          });

        const url =
          URL.createObjectURL(
            blob
          );

        const a =
          document.createElement(
            "a"
          );

        a.href = url;

        a.download = `terminal-log-${Date.now()}.txt`;

        a.click();

        URL.revokeObjectURL(
          url
        );
      };

    const searchInTerminal =
      (value: string) => {
        if (!value)
          return;

        try {
          searchAddonRef.current?.findNext(
            value
          );
        } catch {}
      };

    return (
      <div
        className={cn(
          "flex flex-col h-full bg-background border rounded-lg overflow-hidden",
          className
        )}
      >
        <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/50">
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              <div className="w-3 h-3 rounded-full bg-red-500" />

              <div className="w-3 h-3 rounded-full bg-yellow-500" />

              <div className="w-3 h-3 rounded-full bg-green-500" />
            </div>

            <span className="text-sm font-medium">
              WebContainer Terminal
            </span>

            {isConnected && (
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />

                <span className="text-xs text-muted-foreground">
                  Connected
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            {showSearch && (
              <Input
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(
                    e.target.value
                  );

                  searchInTerminal(
                    e.target.value
                  );
                }}
                className="h-6 w-32 text-xs"
              />
            )}

            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setShowSearch(
                  !showSearch
                )
              }
              className="h-6 w-6 p-0"
            >
              <Search className="h-3 w-3" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={
                copyTerminalContent
              }
              className="h-6 w-6 p-0"
            >
              <Copy className="h-3 w-3" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={
                downloadTerminalLog
              }
              className="h-6 w-6 p-0"
            >
              <Download className="h-3 w-3" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={
                clearTerminal
              }
              className="h-6 w-6 p-0"
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        </div>

        <div className="flex-1 relative min-h-0">
          <div
            ref={terminalRef}
            className="absolute inset-0 p-2"
            style={{
              background:
                terminalThemes[
                  theme
                ].background,
            }}
          />
        </div>
      </div>
    );
  }
);

TerminalComponent.displayName =
  "TerminalComponent";

export default TerminalComponent;