import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";

import type {
  TemplateFolder,
  TemplateItem,
} from "../lib/path-to-json";

import {
  getPlaygroundById,
  SaveUpdatedCode,
} from "../actions";

interface PlaygroundData {
  id: string;
  title?: string;
  template?: TemplateFolder | string | null;
  [key: string]: any;
}

interface UsePlaygroundReturn {
  playgroundData: PlaygroundData | null;
  templateData: TemplateFolder | null;
  isLoading: boolean;
  error: string | null;
  loadPlayground: () => Promise<void>;
  saveTemplateData: (
    data: TemplateFolder
  ) => Promise<void>;
}

function sanitizeTemplate(
  template: any
): TemplateFolder {
  const sanitizeItems = (
    items: any[]
  ): TemplateItem[] => {
    if (!Array.isArray(items)) return [];

    return items.map((item: any) => {
      /**
       * FOLDER
       */
      if (
        item &&
        typeof item === "object" &&
        "folderName" in item
      ) {
        return {
          folderName:
            typeof item.folderName === "string"
              ? item.folderName
              : "folder",

          items: sanitizeItems(item.items || []),
        };
      }

      /**
       * FILE
       */
      return {
        filename:
          typeof item?.filename === "string"
            ? item.filename
            : "file",

        fileExtension:
          typeof item?.fileExtension === "string"
            ? item.fileExtension
            : "",

        content:
          typeof item?.content === "string"
            ? item.content
            : "",
      };
    });
  };

  return {
    folderName:
      typeof template?.folderName === "string"
        ? template.folderName
        : "root",

    items: sanitizeItems(template?.items || []),
  };
}

export const usePlayground = (
  id: string
): UsePlaygroundReturn => {
  const [playgroundData, setPlaygroundData] =
    useState<PlaygroundData | null>(null);

  const [templateData, setTemplateData] =
    useState<TemplateFolder | null>(null);

  const [isLoading, setIsLoading] =
    useState(true);

  const [error, setError] = useState<
    string | null
  >(null);

  const loadPlayground = useCallback(
    async () => {
      if (!id) {
        setError("Invalid playground id");
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setError(null);

        const data =
          await getPlaygroundById(id);

        console.log(
          "PLAYGROUND DATA:",
          data
        );

        if (!data) {
          setError("Playground not found");

          setPlaygroundData(null);

          setTemplateData(null);

          toast.error(
            "Playground not found"
          );

          return;
        }

        setPlaygroundData(data);

        /**
         * MULTIPLE TEMPLATE SOURCES
         */
        const rawTemplate =
          data.template ??
          data.templateData ??
          data.files ??
          null;

        console.log(
          "RAW TEMPLATE:",
          rawTemplate
        );

        let parsedTemplate: TemplateFolder | null =
          null;

        try {
          /**
           * STRING TEMPLATE
           */
          if (
            typeof rawTemplate === "string"
          ) {
            parsedTemplate = JSON.parse(
              rawTemplate
            );
          }

          /**
           * OBJECT TEMPLATE
           */
          else if (
            rawTemplate &&
            typeof rawTemplate === "object"
          ) {
            parsedTemplate =
              rawTemplate as TemplateFolder;
          }
        } catch (e) {
          console.error(
            "Template parse error:",
            e
          );

          parsedTemplate = null;
        }

        /**
         * CRITICAL FIX
         *
         * Sanitizes all files/folders
         * to prevent:
         *
         * - empty package.json
         * - blank page.tsx
         * - malformed nested folders
         * - invalid WebContainer mounts
         */
        if (parsedTemplate) {
          const sanitized =
            sanitizeTemplate(
              parsedTemplate
            );

          setTemplateData(sanitized);
        } else {
          setTemplateData({
            folderName: "root",
            items: [],
          });

          toast.warning(
            "No template found, using empty root structure"
          );
        }
      } catch (error) {
        console.error(
          "Error loading playground:",
          error
        );

        setError(
          "Failed to load playground data"
        );

        toast.error(
          "Failed to load playground data"
        );
      } finally {
        setIsLoading(false);
      }
    },
    [id]
  );

  const saveTemplateData = useCallback(
    async (data: TemplateFolder) => {
      try {
        const sanitized =
          sanitizeTemplate(data);

        await SaveUpdatedCode(
          id,
          sanitized
        );

        setTemplateData(sanitized);

        toast.success(
          "Changes saved successfully"
        );
      } catch (error) {
        console.error(
          "Error saving template data:",
          error
        );

        toast.error(
          "Failed to save changes"
        );
      }
    },
    [id]
  );

  useEffect(() => {
    loadPlayground();
  }, [loadPlayground]);

  return {
    playgroundData,
    templateData,
    isLoading,
    error,
    loadPlayground,
    saveTemplateData,
  };
};