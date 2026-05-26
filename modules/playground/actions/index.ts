"use server";

import { db } from "@/lib/db";

import { TemplateFolder } from "../lib/path-to-json";

import { currentUser } from "@/modules/auth/actions";

/**
 * DEFAULT TEMPLATE
 */
const DEFAULT_TEMPLATE: TemplateFolder = {
  folderName: "root",

  items: [
    {
      filename: "package",

      fileExtension: "json",

      content: `{
  "name": "playground-app",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  },
  "dependencies": {
    "next": "14.2.5",
    "react": "^18",
    "react-dom": "^18"
  }
}`,
    },

    {
      folderName: "app",

      items: [
        {
          filename: "layout",

          fileExtension: "tsx",

          content: `export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
`,
        },

        {
          filename: "page",

          fileExtension: "tsx",

          content: `export default function HomePage() {
  return (
    <div
      style={{
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "32px",
        fontWeight: "bold",
      }}
    >
      Playground Working 🚀
    </div>
  );
}
`,
        },
      ],
    },
  ],
};

/**
 * GET PLAYGROUND
 */
export const getPlaygroundById = async (
  id: string
) => {
  try {
    const playground =
      await db.playground.findUnique({
        where: { id },

        select: {
          id: true,
          title: true,

          templateFiles: {
            select: {
              id: true,
              content: true,
            },
          },
        },
      });

    if (!playground) {
      return null;
    }

    console.log(
      "PLAYGROUND:",
      playground
    );

    let templateFile =
      playground.templateFiles?.[0];

    /**
     * NO TEMPLATE FOUND
     * CREATE DEFAULT TEMPLATE
     */
    if (!templateFile) {
      console.log(
        "No template found. Creating DEFAULT_TEMPLATE"
      );

      templateFile =
        await db.templateFile.create({
          data: {
            playgroundId:
              playground.id,

            content:
              DEFAULT_TEMPLATE as any,
          },
        });
    }

    let parsedTemplate: TemplateFolder;

    try {
      if (
        typeof templateFile.content ===
        "string"
      ) {
        parsedTemplate = JSON.parse(
          templateFile.content
        ) as TemplateFolder;
      } else {
        parsedTemplate =
          templateFile.content as TemplateFolder;
      }

      console.log(
        "PARSED TEMPLATE:",
        JSON.stringify(
          parsedTemplate,
          null,
          2
        )
      );

      /**
       * VALIDATION
       */
      if (
        !parsedTemplate ||
        !parsedTemplate.folderName
      ) {
        throw new Error(
          "Invalid template structure"
        );
      }

      /**
       * EMPTY TEMPLATE FIX
       */
      if (
        !parsedTemplate.items ||
        parsedTemplate.items.length === 0
      ) {
        console.log(
          "Template items empty. Resetting DEFAULT_TEMPLATE"
        );

        parsedTemplate =
          DEFAULT_TEMPLATE;

        await db.templateFile.update({
          where: {
            id: templateFile.id,
          },

          data: {
            content:
              DEFAULT_TEMPLATE as any,
          },
        });
      }

      return {
        id: playground.id,
        title: playground.title,
        template: parsedTemplate,
      };
    } catch (err) {
      console.error(
        "Template parse failed:",
        err
      );

      /**
       * RESET CORRUPTED TEMPLATE
       */
      await db.templateFile.update({
        where: {
          id: templateFile.id,
        },

        data: {
          content:
            DEFAULT_TEMPLATE as any,
        },
      });

      return {
        id: playground.id,
        title: playground.title,
        template: DEFAULT_TEMPLATE,
      };
    }
  } catch (error) {
    console.error(
      "getPlaygroundById error:",
      error
    );

    return null;
  }
};

/**
 * SAVE UPDATED CODE
 */
export const SaveUpdatedCode = async (
  playgroundId: string,
  data: TemplateFolder
) => {
  const user = await currentUser();

  if (!user) {
    throw new Error("Unauthorized");
  }

  try {
    console.log(
      "SAVING TEMPLATE:",
      JSON.stringify(data, null, 2)
    );

    const existing =
      await db.templateFile.findFirst({
        where: {
          playgroundId,
        },
      });

    /**
     * UPDATE EXISTING
     */
    if (existing) {
      return await db.templateFile.update({
        where: {
          id: existing.id,
        },

        data: {
          content: data as any,
        },
      });
    }

    /**
     * CREATE NEW
     */
    return await db.templateFile.create({
      data: {
        playgroundId,
        content: data as any,
      },
    });
  } catch (error) {
    console.error(
      "SaveUpdatedCode error:",
      error
    );

    throw error;
  }
};