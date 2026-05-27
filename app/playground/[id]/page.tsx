"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useParams } from "next/navigation";

import { toast } from "sonner";

import {
  AlertCircle,
  FileText,
  FolderOpen,
  Save,
  Settings,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";

import { Separator } from "@/components/ui/separator";

import {
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar";

import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import LoadingStep from "@/modules/playground/components/loader";

import { PlaygroundEditor } from "@/modules/playground/components/playground-editor";

import { TemplateFileTree } from "@/modules/playground/components/playground-explorer";

import ToggleAI from "@/modules/playground/components/toggle-ai";

import { useAISuggestions } from "@/modules/playground/hooks/useAISuggestion";

import { useFileExplorer } from "@/modules/playground/hooks/useFileExplorer";

import { usePlayground } from "@/modules/playground/hooks/usePlayground";

import { findFilePath } from "@/modules/playground/lib";

import {
  TemplateFile,
  TemplateFolder,
} from "@/modules/playground/lib/path-to-json";

import WebContainerPreview from "@/modules/webcontainers/components/webcontainer-preview";

import { useWebContainer } from "@/modules/webcontainers/hooks/useWebContainer";

const MainPlaygroundPage = () => {
  const params = useParams();

  const id =
    typeof params?.id === "string"
      ? params.id
      : Array.isArray(params?.id)
      ? params.id[0]
      : "";

  const [isPreviewVisible, setIsPreviewVisible] = useState(true);

  // FIXED
  const [isAIEnabled, setIsAIEnabled] =
    useState(true);

  const {
    playgroundData,
    templateData,
    isLoading,
    error,
    saveTemplateData,
  } = usePlayground(id);

  const aiSuggestions = useAISuggestions();

  const {
    setTemplateData,
    setActiveFileId,
    setPlaygroundId,
    setOpenFiles,
    activeFileId,
    closeAllFiles,
    closeFile,
    openFile,
    openFiles,
    handleAddFile,
    handleAddFolder,
    handleDeleteFile,
    handleDeleteFolder,
    handleRenameFile,
    handleRenameFolder,
    updateFileContent,
  } = useFileExplorer();

  const {
    serverUrl,
    isLoading: containerLoading,
    error: containerError,
    instance,
    writeFileSync,
  } = useWebContainer({
    templateData: templateData as TemplateFolder,
  });

  const lastSyncedContent = useRef<
    Map<string, string>
  >(new Map());

  useEffect(() => {
    if (id) {
      setPlaygroundId(id);
    }
  }, [id, setPlaygroundId]);

  useEffect(() => {
    if (
      templateData &&
      openFiles.length === 0
    ) {
      setTemplateData(templateData);
    }
  }, [
    templateData,
    setTemplateData,
    openFiles.length,
  ]);

  const wrappedHandleAddFile = useCallback(
    (
      newFile: TemplateFile,
      parentPath: string
    ) => {
      return handleAddFile(
        newFile,
        parentPath,
        writeFileSync!,
        instance,
        saveTemplateData
      );
    },
    [
      handleAddFile,
      writeFileSync,
      instance,
      saveTemplateData,
    ]
  );

  const wrappedHandleAddFolder = useCallback(
    (
      newFolder: TemplateFolder,
      parentPath: string
    ) => {
      return handleAddFolder(
        newFolder,
        parentPath,
        instance,
        saveTemplateData
      );
    },
    [
      handleAddFolder,
      instance,
      saveTemplateData,
    ]
  );

  const wrappedHandleDeleteFile = useCallback(
    (
      file: TemplateFile,
      parentPath: string
    ) => {
      return handleDeleteFile(
        file,
        parentPath,
        saveTemplateData
      );
    },
    [handleDeleteFile, saveTemplateData]
  );

  const wrappedHandleDeleteFolder = useCallback(
    (
      folder: TemplateFolder,
      parentPath: string
    ) => {
      return handleDeleteFolder(
        folder,
        parentPath,
        saveTemplateData
      );
    },
    [handleDeleteFolder, saveTemplateData]
  );

  const wrappedHandleRenameFile = useCallback(
    (
      file: TemplateFile,
      newFilename: string,
      newExtension: string,
      parentPath: string
    ) => {
      return handleRenameFile(
        file,
        newFilename,
        newExtension,
        parentPath,
        saveTemplateData
      );
    },
    [handleRenameFile, saveTemplateData]
  );

  const wrappedHandleRenameFolder = useCallback(
    (
      folder: TemplateFolder,
      newFolderName: string,
      parentPath: string
    ) => {
      return handleRenameFolder(
        folder,
        newFolderName,
        parentPath,
        saveTemplateData
      );
    },
    [handleRenameFolder, saveTemplateData]
  );

  const activeFile = openFiles.find(
    (file) => file.id === activeFileId
  );

  const hasUnsavedChanges =
    openFiles.some(
      (file) => file.hasUnsavedChanges
    );

  const handleFileSelect = (
    file: TemplateFile
  ) => {
    openFile(file);
  };

  const handleSave = useCallback(
    async (fileId?: string) => {
      const targetFileId =
        fileId || activeFileId;

      if (!targetFileId) return;

      const fileToSave = openFiles.find(
        (f) => f.id === targetFileId
      );

      if (!fileToSave) return;

      const latestTemplateData =
        useFileExplorer.getState()
          .templateData;

      if (!latestTemplateData) return;

      try {
        const filePath = findFilePath(
          fileToSave,
          latestTemplateData
        );

        if (!filePath) {
          toast.error(
            `Could not find path for file: ${fileToSave.filename}.${fileToSave.fileExtension}`
          );
          return;
        }

        const updatedTemplateData =
          JSON.parse(
            JSON.stringify(
              latestTemplateData
            )
          );

        const updateContent = (
          items: any[]
        ): any[] =>
          items.map((item) => {
            if ("folderName" in item) {
              return {
                ...item,
                items: updateContent(
                  item.items
                ),
              };
            }

            if (
              item.filename ===
                fileToSave.filename &&
              item.fileExtension ===
                fileToSave.fileExtension
            ) {
              return {
                ...item,
                content:
                  fileToSave.content,
              };
            }

            return item;
          });

        updatedTemplateData.items =
          updateContent(
            updatedTemplateData.items
          );

        if (writeFileSync) {
          await writeFileSync(
            filePath,
            fileToSave.content
          );

          lastSyncedContent.current.set(
            fileToSave.id,
            fileToSave.content
          );

          if (instance?.fs) {
            await instance.fs.writeFile(
              filePath,
              fileToSave.content
            );
          }
        }

        await saveTemplateData(
          updatedTemplateData
        );

        setTemplateData(
          updatedTemplateData
        );

        const updatedOpenFiles =
          openFiles.map((f) =>
            f.id === targetFileId
              ? {
                  ...f,
                  content:
                    fileToSave.content,
                  originalContent:
                    fileToSave.content,
                  hasUnsavedChanges: false,
                }
              : f
          );

        setOpenFiles(updatedOpenFiles);

        toast.success(
          `Saved ${fileToSave.filename}.${fileToSave.fileExtension}`
        );
      } catch (error) {
        console.error(
          "Error saving file:",
          error
        );

        toast.error(
          `Failed to save ${fileToSave.filename}.${fileToSave.fileExtension}`
        );
      }
    },
    [
      activeFileId,
      openFiles,
      writeFileSync,
      instance,
      saveTemplateData,
      setTemplateData,
      setOpenFiles,
    ]
  );

  const handleSaveAll = async () => {
    const unsavedFiles =
      openFiles.filter(
        (f) => f.hasUnsavedChanges
      );

    if (unsavedFiles.length === 0) {
      toast.info("No unsaved changes");
      return;
    }

    try {
      await Promise.all(
        unsavedFiles.map((f) =>
          handleSave(f.id)
        )
      );

      toast.success(
        `Saved ${unsavedFiles.length} file(s)`
      );
    } catch {
      toast.error(
        "Failed to save some files"
      );
    }
  };

  useEffect(() => {
    const handleKeyDown = (
      e: KeyboardEvent
    ) => {
      if (
        e.ctrlKey &&
        e.key === "s"
      ) {
        e.preventDefault();
        handleSave();
      }
    };

    window.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () =>
      window.removeEventListener(
        "keydown",
        handleKeyDown
      );
  }, [handleSave]);

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-screen p-4">
        <AlertCircle className="h-12 w-12 text-red-500 mb-4" />

        <h2 className="text-xl font-semibold text-red-600 mb-2">
          Something went wrong
        </h2>

        <p className="text-gray-600 mb-4">
          {error}
        </p>

        <Button
          onClick={() =>
            window.location.reload()
          }
          variant="destructive"
        >
          Try Again
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <LoadingStep
          currentStep={1}
          step={1}
          label="Loading Playground"
        />
      </div>
    );
  }

  if (!templateData) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4">
        <FolderOpen className="h-12 w-12 text-yellow-500" />

        <p>
          No template data available
        </p>

        <Button
          onClick={() =>
            window.location.reload()
          }
        >
          Reload
        </Button>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <>
        <TemplateFileTree
          data={templateData}
          onFileSelect={handleFileSelect}
          selectedFile={activeFile}
          title="File Explorer"
          onAddFile={
            wrappedHandleAddFile
          }
          onAddFolder={
            wrappedHandleAddFolder
          }
          onDeleteFile={
            wrappedHandleDeleteFile
          }
          onDeleteFolder={
            wrappedHandleDeleteFolder
          }
          onRenameFile={
            wrappedHandleRenameFile
          }
          onRenameFolder={
            wrappedHandleRenameFolder
          }
        />

        <SidebarInset className="h-screen overflow-hidden">
          <div className="flex items-center justify-between border-b px-4 h-14">
            <div className="flex items-center gap-2">
              <SidebarTrigger />

              <Separator
                orientation="vertical"
                className="h-4"
              />

              <h1 className="font-semibold text-sm">
                {playgroundData?.title ||
                  "Playground"}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={
                      handleSaveAll
                    }
                    disabled={
                      !hasUnsavedChanges
                    }
                  >
                    <Save className="h-4 w-4 mr-2" />
                    Save All
                  </Button>
                </TooltipTrigger>

                <TooltipContent>
                  Save all unsaved files
                </TooltipContent>
              </Tooltip>

              {/* FIXED */}
              <ToggleAI
                isEnabled={isAIEnabled}
                onToggle={setIsAIEnabled}
                suggestionLoading={
                  aiSuggestions.suggestionLoading
                }
                loadingProgress={0}
                activeFeature="AI Suggestions"
              />

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                  >
                    <Settings className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() =>
                      setIsPreviewVisible(
                        !isPreviewVisible
                      )
                    }
                  >
                    {isPreviewVisible
                      ? "Hide Preview"
                      : "Show Preview"}
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem
                    onClick={
                      closeAllFiles
                    }
                  >
                    Close All Tabs
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <ResizablePanelGroup
            direction="horizontal"
            className="flex-1 h-[calc(100vh-56px)]"
          >
            <ResizablePanel defaultSize={50}>
              <div className="h-full flex flex-col">
                <Tabs
                  value={activeFileId || ""}
                  className="w-full"
                >
                  <TabsList className="w-full justify-start overflow-x-auto rounded-none border-b bg-background h-11">
                    {openFiles.map((file) => (
                      <div
                        key={file.id}
                        className="relative group flex items-center"
                      >
                        <TabsTrigger
                          value={file.id}
                          onClick={() =>
                            setActiveFileId(
                              file.id
                            )
                          }
                          className="pr-8"
                        >
                          <FileText className="h-4 w-4 mr-2" />

                          {file.filename}.
                          {file.fileExtension}

                          {file.hasUnsavedChanges && (
                            <span className="ml-1 text-yellow-500">
                              •
                            </span>
                          )}
                        </TabsTrigger>

                        <div
                          role="button"
                          tabIndex={0}
                          className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 cursor-pointer z-10"
                          onClick={(e) => {
                            e.stopPropagation();
                            closeFile(file.id);
                          }}
                          onKeyDown={(e) => {
                            if (
                              e.key ===
                                "Enter" ||
                              e.key === " "
                            ) {
                              e.preventDefault();
                              closeFile(file.id);
                            }
                          }}
                        >
                          <X className="h-3 w-3" />
                        </div>
                      </div>
                    ))}
                  </TabsList>
                </Tabs>

                <div className="flex-1 overflow-hidden">
                  {activeFile ? (
                    <PlaygroundEditor
                      activeFile={
                        activeFile
                      }
                      content={
                        activeFile.content
                      }
                      onContentChange={(
                        value
                      ) => {
                        updateFileContent(
                          activeFile.id,
                          value
                        );
                      }}
                      suggestion={
                        aiSuggestions.suggestion
                      }
                      suggestionLoading={
                        aiSuggestions.suggestionLoading
                      }
                      suggestionPosition={
                        aiSuggestions.suggestionPosition
                      }
                      onAcceptSuggestion={
                        aiSuggestions.handleAcceptSuggestion
                      }
                      onRejectSuggestion={
                        aiSuggestions.handleRejectSuggestion
                      }
                      onTriggerSuggestion={(
                        type,
                        editor
                      ) => {
                        if (
                          !isAIEnabled
                        ) {
                          toast.error(
                            "AI is disabled"
                          );
                          return;
                        }

                        aiSuggestions.handleTriggerSuggestion(
                          type,
                          editor,
                          activeFile
                        );
                      }}
                    />
                  ) : (
                    <div className="h-full flex items-center justify-center text-muted-foreground">
                      Select a file to
                      start editing
                    </div>
                  )}
                </div>
              </div>
            </ResizablePanel>

            {isPreviewVisible && (
              <>
                <ResizableHandle />

                <ResizablePanel defaultSize={50}>
                  <WebContainerPreview
                    templateData={
                      templateData as TemplateFolder
                    }
                    serverUrl={
                      serverUrl
                    }
                    isLoading={
                      containerLoading
                    }
                    error={
                      containerError
                    }
                    instance={instance}
                    writeFileSync={
                      writeFileSync
                    }
                  />
                </ResizablePanel>
              </>
            )}
          </ResizablePanelGroup>
        </SidebarInset>
      </>
    </TooltipProvider>
  );
};

export default MainPlaygroundPage;  