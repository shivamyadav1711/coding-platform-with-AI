"use client";

import React, {
  useEffect,
  useState,
  useRef,
} from "react";

import { transformToWebContainerFormat } from "../hooks/transformer";

import {
  CheckCircle,
  Loader2,
  XCircle,
} from "lucide-react";

import { Progress } from "@/components/ui/progress";

import { WebContainer } from "@webcontainer/api";

import { TemplateFolder } from "@/modules/playground/lib/path-to-json";

import TerminalComponent from "./terminal";

interface WebContainerPreviewProps {
  templateData: TemplateFolder;
  serverUrl: string;
  isLoading: boolean;
  error: string | null;
  instance: WebContainer | null;
  writeFileSync: (
    path: string,
    content: string
  ) => Promise<void>;
  forceResetup?: boolean;
}

const TOTAL_STEPS = 4;

// ✅ Always-injected files so Next.js inside WebContainer can parse TSX/JSX
const REQUIRED_CONFIG_FILES: Record<string, any> = {
  "tsconfig.json": {
    file: {
      contents: JSON.stringify(
        {
          compilerOptions: {
            target: "es5",
            lib: ["dom", "dom.iterable", "esnext"],
            allowJs: true,
            skipLibCheck: true,
            strict: false,
            noEmit: true,
            esModuleInterop: true,
            module: "esnext",
            moduleResolution: "bundler",
            resolveJsonModule: true,
            isolatedModules: true,
            jsx: "preserve",
            incremental: true,
            plugins: [{ name: "next" }],
            paths: { "@/*": ["./*"] },
          },
          include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
          exclude: ["node_modules"],
        },
        null,
        2
      ),
    },
  },
  "next.config.js": {
    file: {
      contents: `/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
}
module.exports = nextConfig
`,
    },
  },
};

// ✅ Fixes common syntax errors in user-provided file content before mounting.
// The DB-stored page.tsx has a missing comma: `alignItems: "center"\n  justifyContent`
// This sanitizer catches that pattern and similar issues.
function sanitizeFileContent(filename: string, content: string): string {
  if (!filename.endsWith(".tsx") && !filename.endsWith(".ts") && !filename.endsWith(".jsx") && !filename.endsWith(".js")) {
    return content;
  }

  // Fix missing commas in object literals — the specific bug in the stored template:
  // `alignItems: "center"\n        justifyContent` → `alignItems: "center",\n        justifyContent`
  // Pattern: a line ending with a string/number value followed by a line starting with a property name
  let fixed = content;

  // Fix: value (string/number/boolean) on one line, next non-empty line is another property (word: )
  fixed = fixed.replace(
    /(["'\d])\s*\n(\s+)([a-zA-Z_$][a-zA-Z0-9_$]*\s*:)/g,
    (match, endChar, whitespace, nextProp) => {
      return `${endChar},\n${whitespace}${nextProp}`;
    }
  );

  return fixed;
}

const WebContainerPreview = ({
  templateData,
  error,
  instance,
  isLoading,
}: WebContainerPreviewProps) => {
  const [previewUrl, setPreviewUrl] = useState("");
  const [currentStep, setCurrentStep] = useState(0);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [isSetupComplete, setIsSetupComplete] = useState(false);
  const [isSetupInProgress, setIsSetupInProgress] = useState(false);

  const terminalRef = useRef<any>(null);
  const mountedRef = useRef(false);
  const hasStartedRef = useRef(false);
  const serverListenerRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setPreviewUrl("");
    setCurrentStep(0);
    setSetupError(null);
    setIsSetupComplete(false);
    setIsSetupInProgress(false);
    hasStartedRef.current = false;
  }, [templateData]);

  useEffect(() => {
    if (!instance) {
      console.log("WebContainer instance not ready");
      return;
    }

    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    console.log("INSTANCE READY");

    let cancelled = false;

    const start = async () => {
      try {
        setIsSetupInProgress(true);
        setSetupError(null);

        // STEP 1 — Transform template
        setCurrentStep(1);
        terminalRef.current?.writeToTerminal("🔄 Transforming template...\r\n");

        const rawFiles = transformToWebContainerFormat({
          folderName: templateData?.folderName || "root",
          items: templateData?.items || [],
        });

        console.log("FILES TO MOUNT:", rawFiles);

        if (!rawFiles || typeof rawFiles !== "object") {
          throw new Error("Invalid transformed files");
        }

        // ✅ Sanitize file contents to fix syntax errors from DB (e.g. missing commas)
        const sanitizeTree = (tree: Record<string, any>): Record<string, any> => {
          const result: Record<string, any> = {};
          for (const [key, value] of Object.entries(tree)) {
            if (value?.file?.contents !== undefined) {
              result[key] = {
                file: {
                  contents: sanitizeFileContent(key, value.file.contents),
                },
              };
            } else if (value?.directory) {
              result[key] = {
                directory: sanitizeTree(value.directory),
              };
            } else {
              result[key] = value;
            }
          }
          return result;
        };

        const sanitizedUserFiles = sanitizeTree(rawFiles);

        // Merge: required configs first, user files override
        const files = {
          ...REQUIRED_CONFIG_FILES,
          ...sanitizedUserFiles,
        };

        if (cancelled) return;

        // STEP 2 — Mount files
        setCurrentStep(2);
        terminalRef.current?.writeToTerminal("📁 Mounting files...\r\n");

        await instance.mount(files);

        console.log("FILES MOUNTED SUCCESSFULLY");
        terminalRef.current?.writeToTerminal("✅ Files mounted\r\n");

        if (cancelled) return;

        // STEP 3 — Install dependencies
        setCurrentStep(3);
        terminalRef.current?.writeToTerminal("📦 Installing dependencies...\r\n");

        const installProcess = await instance.spawn("npm", ["install"]);

        installProcess.output.pipeTo(
          new WritableStream({
            write(data) {
              terminalRef.current?.writeToTerminal(data);
            },
          })
        );

        const installExitCode = await installProcess.exit;
        console.log("INSTALL EXIT CODE:", installExitCode);

        if (installExitCode !== 0) {
          throw new Error("npm install failed");
        }

        terminalRef.current?.writeToTerminal("\r\n✅ Dependencies installed\r\n");

        if (cancelled) return;

        // STEP 4 — Start server
        setCurrentStep(4);
        terminalRef.current?.writeToTerminal("🚀 Starting Next.js server...\r\n");

        if (!serverListenerRef.current) {
          instance.on("server-ready", (_port, url) => {
            console.log("SERVER READY:", url);
            if (!mountedRef.current) return;

            terminalRef.current?.writeToTerminal(`\r\n🌐 Server ready: ${url}\r\n`);
            setPreviewUrl(url);
            setIsSetupComplete(true);
            setIsSetupInProgress(false);
          });

          serverListenerRef.current = true;
        }

        const devProcess = await instance.spawn("npm", [
          "run",
          "dev",
          "--",
          "--hostname",
          "0.0.0.0",
        ]);

        devProcess.output.pipeTo(
          new WritableStream({
            write(data) {
              terminalRef.current?.writeToTerminal(data);
            },
          })
        );

        terminalRef.current?.writeToTerminal("\r\n⏳ Waiting for Next.js server...\r\n");
      } catch (err) {
        console.error("SETUP ERROR:", err);
        const message = err instanceof Error ? err.message : "Unknown error";
        terminalRef.current?.writeToTerminal(`\r\n❌ ${message}\r\n`);

        if (mountedRef.current) {
          setSetupError(message);
          setIsSetupInProgress(false);
        }
      }
    };

    start();

    return () => {
      cancelled = true;
    };
  }, [instance, templateData]);

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="h-10 w-10 animate-spin mx-auto text-blue-500" />
          <h2 className="text-lg font-semibold">Initializing WebContainer</h2>
        </div>
      </div>
    );
  }

  if (error || setupError) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="bg-red-50 text-red-600 p-6 rounded-lg max-w-lg">
          <div className="flex items-center gap-2 mb-3">
            <XCircle className="h-5 w-5" />
            <h2 className="font-semibold">Error</h2>
          </div>
          <p className="text-sm">{error || setupError}</p>
        </div>
      </div>
    );
  }

  const getStepIcon = (step: number) => {
    if (step < currentStep) return <CheckCircle className="h-5 w-5 text-green-500" />;
    if (step === currentStep) return <Loader2 className="h-5 w-5 animate-spin text-blue-500" />;
    return <div className="h-5 w-5 rounded-full border border-gray-400" />;
  };

  return (
    <div className="h-full flex flex-col">
      {!previewUrl ? (
        <>
          <div className="max-w-md mx-auto p-6 m-5 bg-white dark:bg-zinc-900 rounded-lg border">
            <Progress value={(currentStep / TOTAL_STEPS) * 100} />
            <div className="space-y-4 mt-5">
              {[
                "Transforming template",
                "Mounting files",
                "Installing dependencies",
                "Starting server",
              ].map((label, index) => (
                <div key={label} className="flex items-center gap-3">
                  {getStepIcon(index + 1)}
                  <span className="text-sm font-medium">{label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex-1 p-4 overflow-hidden">
            <TerminalComponent
              ref={terminalRef}
              webContainerInstance={instance}
              theme="dark"
              className="h-full"
            />
          </div>
        </>
      ) : (
        <div className="h-full flex flex-col">
          <iframe
            title="preview"
            src={previewUrl}
            key={previewUrl}
            sandbox="allow-same-origin allow-scripts allow-forms allow-modals"
            allow="cross-origin-isolated"
            className="flex-1 w-full border-none bg-white"
          />
          <div className="h-64 border-t">
            <TerminalComponent
              ref={terminalRef}
              webContainerInstance={instance}
              theme="dark"
              className="h-full"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default WebContainerPreview;
