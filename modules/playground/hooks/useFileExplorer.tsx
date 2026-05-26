import { create } from "zustand";
import { toast } from "sonner";

import {
  TemplateFile,
  TemplateFolder,
} from "../lib/path-to-json";

import { generateFileId } from "../lib";

interface OpenFile extends TemplateFile {
  id: string;
  hasUnsavedChanges: boolean;
  content: string;
  originalContent: string;
}

interface FileExplorerState {
  playgroundId: string;
  templateData: TemplateFolder | null;
  openFiles: OpenFile[];
  activeFileId: string | null;
  editorContent: string;

  setPlaygroundId: (id: string) => void;
  setTemplateData: (
    data: TemplateFolder | null
  ) => void;
  setEditorContent: (
    content: string
  ) => void;
  setOpenFiles: (files: OpenFile[]) => void;
  setActiveFileId: (
    fileId: string | null
  ) => void;

  openFile: (file: TemplateFile) => void;
  closeFile: (fileId: string) => void;
  closeAllFiles: () => void;

  handleAddFile: (
    newFile: TemplateFile,
    parentPath: string,
    writeFileSync: (
      filePath: string,
      content: string
    ) => Promise<void>,
    instance: any,
    saveTemplateData: (
      data: TemplateFolder
    ) => Promise<void>
  ) => Promise<void>;

  handleAddFolder: (
    newFolder: TemplateFolder,
    parentPath: string,
    instance: any,
    saveTemplateData: (
      data: TemplateFolder
    ) => Promise<void>
  ) => Promise<void>;

  handleDeleteFile: (
    file: TemplateFile,
    parentPath: string,
    saveTemplateData: (
      data: TemplateFolder
    ) => Promise<void>
  ) => Promise<void>;

  handleDeleteFolder: (
    folder: TemplateFolder,
    parentPath: string,
    saveTemplateData: (
      data: TemplateFolder
    ) => Promise<void>
  ) => Promise<void>;

  handleRenameFile: (
    file: TemplateFile,
    newFilename: string,
    newExtension: string,
    parentPath: string,
    saveTemplateData: (
      data: TemplateFolder
    ) => Promise<void>
  ) => Promise<void>;

  handleRenameFolder: (
    folder: TemplateFolder,
    newFolderName: string,
    parentPath: string,
    saveTemplateData: (
      data: TemplateFolder
    ) => Promise<void>
  ) => Promise<void>;

  updateFileContent: (
    fileId: string,
    content: string
  ) => void;
}

function sanitizeContent(
  content: unknown
): string {
  if (typeof content === "string") {
    return content;
  }

  if (
    content === null ||
    content === undefined
  ) {
    return "";
  }

  try {
    return String(content);
  } catch {
    return "";
  }
}

export const useFileExplorer =
  create<FileExplorerState>(
    (set, get) => ({
      templateData: null,
      playgroundId: "",
      openFiles: [],
      activeFileId: null,
      editorContent: "",

      setTemplateData: (data) =>
        set({ templateData: data }),

      setPlaygroundId: (id) =>
        set({ playgroundId: id }),

      setEditorContent: (content) =>
        set({
          editorContent:
            sanitizeContent(content),
        }),

      setOpenFiles: (files) =>
        set({
          openFiles: files.map((file) => ({
            ...file,
            content: sanitizeContent(
              file.content
            ),
            originalContent:
              sanitizeContent(
                file.originalContent
              ),
          })),
        }),

      setActiveFileId: (fileId) => {
        const { openFiles } = get();

        const activeFile =
          openFiles.find(
            (f) => f.id === fileId
          );

        set({
          activeFileId: fileId,
          editorContent: activeFile
            ? sanitizeContent(
                activeFile.content
              )
            : "",
        });
      },

      openFile: (file) => {
        const templateData =
          get().templateData;

        if (!templateData) return;

        const fileId = generateFileId(
          file,
          templateData
        );

        const { openFiles } = get();

        const existingFile =
          openFiles.find(
            (f) => f.id === fileId
          );

        if (existingFile) {
          set({
            activeFileId: fileId,
            editorContent:
              sanitizeContent(
                existingFile.content
              ),
          });

          return;
        }

        const safeContent =
          sanitizeContent(file.content);

        const newOpenFile: OpenFile = {
          ...file,
          content: safeContent,
          originalContent:
            safeContent,
          id: fileId,
          hasUnsavedChanges: false,
        };

        set((state) => ({
          openFiles: [
            ...state.openFiles,
            newOpenFile,
          ],
          activeFileId: fileId,
          editorContent:
            safeContent,
        }));
      },

      closeFile: (fileId) => {
        const {
          openFiles,
          activeFileId,
        } = get();

        const newFiles =
          openFiles.filter(
            (f) => f.id !== fileId
          );

        let newActiveFileId =
          activeFileId;

        let newEditorContent =
          get().editorContent;

        if (
          activeFileId === fileId
        ) {
          if (newFiles.length > 0) {
            const lastFile =
              newFiles[
                newFiles.length - 1
              ];

            newActiveFileId =
              lastFile.id;

            newEditorContent =
              sanitizeContent(
                lastFile.content
              );
          } else {
            newActiveFileId =
              null;

            newEditorContent = "";
          }
        }

        set({
          openFiles: newFiles,
          activeFileId:
            newActiveFileId,
          editorContent:
            newEditorContent,
        });
      },

      closeAllFiles: () => {
        set({
          openFiles: [],
          activeFileId: null,
          editorContent: "",
        });
      },

      handleAddFile: async (
        newFile,
        parentPath,
        writeFileSync,
        instance,
        saveTemplateData
      ) => {
        const { templateData } =
          get();

        if (!templateData) return;

        try {
          const updatedTemplateData =
            JSON.parse(
              JSON.stringify(
                templateData
              )
            ) as TemplateFolder;

          const pathParts =
            parentPath.split("/");

          let currentFolder =
            updatedTemplateData;

          for (const part of pathParts) {
            if (part) {
              const nextFolder =
                currentFolder.items.find(
                  (item) =>
                    "folderName" in
                      item &&
                    item.folderName ===
                      part
                ) as TemplateFolder;

              if (nextFolder) {
                currentFolder =
                  nextFolder;
              }
            }
          }

          const safeFile = {
            ...newFile,
            content:
              sanitizeContent(
                newFile.content
              ),
          };

          currentFolder.items.push(
            safeFile
          );

          set({
            templateData:
              updatedTemplateData,
          });

          toast.success(
            `Created file: ${safeFile.filename}.${safeFile.fileExtension}`
          );

          await saveTemplateData(
            updatedTemplateData
          );

          if (writeFileSync) {
            const filePath =
              parentPath
                ? `${parentPath}/${safeFile.filename}.${safeFile.fileExtension}`
                : `${safeFile.filename}.${safeFile.fileExtension}`;

            await writeFileSync(
              filePath,
              safeFile.content
            );
          }

          get().openFile(safeFile);
        } catch (error) {
          console.error(
            "Error adding file:",
            error
          );

          toast.error(
            "Failed to create file"
          );
        }
      },

      handleAddFolder: async (
        newFolder,
        parentPath,
        instance,
        saveTemplateData
      ) => {
        const { templateData } =
          get();

        if (!templateData) return;

        try {
          const updatedTemplateData =
            JSON.parse(
              JSON.stringify(
                templateData
              )
            ) as TemplateFolder;

          const pathParts =
            parentPath.split("/");

          let currentFolder =
            updatedTemplateData;

          for (const part of pathParts) {
            if (part) {
              const nextFolder =
                currentFolder.items.find(
                  (item) =>
                    "folderName" in
                      item &&
                    item.folderName ===
                      part
                ) as TemplateFolder;

              if (nextFolder) {
                currentFolder =
                  nextFolder;
              }
            }
          }

          currentFolder.items.push(
            newFolder
          );

          set({
            templateData:
              updatedTemplateData,
          });

          toast.success(
            `Created folder: ${newFolder.folderName}`
          );

          await saveTemplateData(
            updatedTemplateData
          );

          if (instance?.fs) {
            const folderPath =
              parentPath
                ? `${parentPath}/${newFolder.folderName}`
                : newFolder.folderName;

            await instance.fs.mkdir(
              folderPath,
              {
                recursive: true,
              }
            );
          }
        } catch (error) {
          console.error(
            "Error adding folder:",
            error
          );

          toast.error(
            "Failed to create folder"
          );
        }
      },

      handleDeleteFile: async (
        file,
        parentPath,
        saveTemplateData
      ) => {
        const {
          templateData,
          openFiles,
        } = get();

        if (!templateData) return;

        try {
          const updatedTemplateData =
            JSON.parse(
              JSON.stringify(
                templateData
              )
            ) as TemplateFolder;

          const pathParts =
            parentPath.split("/");

          let currentFolder =
            updatedTemplateData;

          for (const part of pathParts) {
            if (part) {
              const nextFolder =
                currentFolder.items.find(
                  (item) =>
                    "folderName" in
                      item &&
                    item.folderName ===
                      part
                ) as TemplateFolder;

              if (nextFolder) {
                currentFolder =
                  nextFolder;
              }
            }
          }

          currentFolder.items =
            currentFolder.items.filter(
              (item) =>
                !(
                  "filename" in
                    item &&
                  item.filename ===
                    file.filename &&
                  item.fileExtension ===
                    file.fileExtension
                )
            );

          const fileId =
            generateFileId(
              file,
              templateData
            );

          const openFile =
            openFiles.find(
              (f) => f.id === fileId
            );

          if (openFile) {
            get().closeFile(fileId);
          }

          set({
            templateData:
              updatedTemplateData,
          });

          await saveTemplateData(
            updatedTemplateData
          );

          toast.success(
            `Deleted file: ${file.filename}.${file.fileExtension}`
          );
        } catch (error) {
          console.error(
            "Error deleting file:",
            error
          );

          toast.error(
            "Failed to delete file"
          );
        }
      },

      handleDeleteFolder: async (
        folder,
        parentPath,
        saveTemplateData
      ) => {
        const { templateData } =
          get();

        if (!templateData) return;

        try {
          const rootCopy =
            JSON.parse(
              JSON.stringify(
                templateData
              )
            ) as TemplateFolder;

          const updatedTemplateData =
            rootCopy;

          const pathParts =
            parentPath.split("/");

          let currentFolder =
            updatedTemplateData;

          for (const part of pathParts) {
            if (part) {
              const nextFolder =
                currentFolder.items.find(
                  (item) =>
                    "folderName" in
                      item &&
                    item.folderName ===
                      part
                ) as TemplateFolder;

              if (nextFolder) {
                currentFolder =
                  nextFolder;
              }
            }
          }

          currentFolder.items =
            currentFolder.items.filter(
              (item) =>
                !(
                  "folderName" in
                    item &&
                  item.folderName ===
                    folder.folderName
                )
            );

          set({
            templateData:
              updatedTemplateData,
          });

          await saveTemplateData(
            updatedTemplateData
          );

          toast.success(
            `Deleted folder: ${folder.folderName}`
          );
        } catch (error) {
          console.error(
            "Error deleting folder:",
            error
          );

          toast.error(
            "Failed to delete folder"
          );
        }
      },

      handleRenameFile: async (
        file,
        newFilename,
        newExtension,
        parentPath,
        saveTemplateData
      ) => {
        const {
          templateData,
          openFiles,
          activeFileId,
        } = get();

        if (!templateData) return;

        const oldFileId =
          generateFileId(
            file,
            templateData
          );

        const newFile = {
          ...file,
          filename:
            newFilename,
          fileExtension:
            newExtension,
        };

        const newFileId =
          generateFileId(
            newFile,
            templateData
          );

        try {
          const updatedTemplateData =
            JSON.parse(
              JSON.stringify(
                templateData
              )
            ) as TemplateFolder;

          const pathParts =
            parentPath.split("/");

          let currentFolder =
            updatedTemplateData;

          for (const part of pathParts) {
            if (part) {
              const nextFolder =
                currentFolder.items.find(
                  (item) =>
                    "folderName" in
                      item &&
                    item.folderName ===
                      part
                ) as TemplateFolder;

              if (nextFolder) {
                currentFolder =
                  nextFolder;
              }
            }
          }

          const fileIndex =
            currentFolder.items.findIndex(
              (item) =>
                "filename" in
                  item &&
                item.filename ===
                  file.filename &&
                item.fileExtension ===
                  file.fileExtension
            );

          if (fileIndex !== -1) {
            const updatedFile = {
              ...currentFolder.items[
                fileIndex
              ],
              filename:
                newFilename,
              fileExtension:
                newExtension,
            } as TemplateFile;

            currentFolder.items[
              fileIndex
            ] = updatedFile;

            const updatedOpenFiles =
              openFiles.map((f) =>
                f.id === oldFileId
                  ? {
                      ...f,
                      id: newFileId,
                      filename:
                        newFilename,
                      fileExtension:
                        newExtension,
                    }
                  : f
              );

            set({
              templateData:
                updatedTemplateData,
              openFiles:
                updatedOpenFiles,
              activeFileId:
                activeFileId ===
                oldFileId
                  ? newFileId
                  : activeFileId,
            });

            await saveTemplateData(
              updatedTemplateData
            );

            toast.success(
              `Renamed file to: ${newFilename}.${newExtension}`
            );
          }
        } catch (error) {
          console.error(
            "Error renaming file:",
            error
          );

          toast.error(
            "Failed to rename file"
          );
        }
      },

      handleRenameFolder: async (
        folder,
        newFolderName,
        parentPath,
        saveTemplateData
      ) => {
        const { templateData } =
          get();

        if (!templateData) return;

        try {
          const updatedTemplateData =
            JSON.parse(
              JSON.stringify(
                templateData
              )
            ) as TemplateFolder;

          const pathParts =
            parentPath.split("/");

          let currentFolder =
            updatedTemplateData;

          for (const part of pathParts) {
            if (part) {
              const nextFolder =
                currentFolder.items.find(
                  (item) =>
                    "folderName" in
                      item &&
                    item.folderName ===
                      part
                ) as TemplateFolder;

              if (nextFolder) {
                currentFolder =
                  nextFolder;
              }
            }
          }

          const folderIndex =
            currentFolder.items.findIndex(
              (item) =>
                "folderName" in
                  item &&
                item.folderName ===
                  folder.folderName
            );

          if (folderIndex !== -1) {
            const updatedFolder = {
              ...currentFolder.items[
                folderIndex
              ],
              folderName:
                newFolderName,
            } as TemplateFolder;

            currentFolder.items[
              folderIndex
            ] = updatedFolder;

            set({
              templateData:
                updatedTemplateData,
            });

            await saveTemplateData(
              updatedTemplateData
            );

            toast.success(
              `Renamed folder to: ${newFolderName}`
            );
          }
        } catch (error) {
          console.error(
            "Error renaming folder:",
            error
          );

          toast.error(
            "Failed to rename folder"
          );
        }
      },

      updateFileContent: (
        fileId,
        content
      ) => {
        const safeContent =
          sanitizeContent(content);

        set((state) => ({
          openFiles:
            state.openFiles.map(
              (file) =>
                file.id === fileId
                  ? {
                      ...file,
                      content:
                        safeContent,
                      hasUnsavedChanges:
                        safeContent !==
                        file.originalContent,
                    }
                  : file
            ),

          editorContent:
            fileId ===
            state.activeFileId
              ? safeContent
              : state.editorContent,
        }));
      },
    })
  );