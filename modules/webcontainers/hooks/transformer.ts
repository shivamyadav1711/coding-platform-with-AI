import {
  TemplateFile,
  TemplateFolder,
} from "@/modules/playground/lib/path-to-json";

type WebContainerFileSystemTree = {
  [name: string]:
    | {
        file: {
          contents: string;
        };
      }
    | {
        directory: WebContainerFileSystemTree;
      };
};

export function transformToWebContainerFormat(
  folder: TemplateFolder
): WebContainerFileSystemTree {
  const result: WebContainerFileSystemTree =
    {};

  if (!folder?.items) {
    return result;
  }

  for (const item of folder.items) {
    // FILE
    if ("filename" in item) {
      const file =
        item as TemplateFile;

      const fullName = `${file.filename}.${file.fileExtension}`;

      result[fullName] = {
        file: {
          contents:
            file.content || "",
        },
      };
    }

    // FOLDER
    else if ("folderName" in item) {
      const subFolder =
        item as TemplateFolder;

      result[subFolder.folderName] =
        {
          directory:
            transformToWebContainerFormat(
              subFolder
            ),
        };
    }
  }

  return result;
}