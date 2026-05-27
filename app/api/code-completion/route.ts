import {
  type NextRequest,
  NextResponse,
} from "next/server";

interface CodeSuggestionRequest {
  fileContent: string;
  cursorLine: number;
  cursorColumn: number;
  suggestionType: string;
  fileName?: string;
}

interface CodeContext {
  language: string;
  framework: string;
  beforeContext: string;
  currentLine: string;
  afterContext: string;
  cursorPosition: {
    line: number;
    column: number;
  };
}

export async function POST(
  request: NextRequest
) {
  try {
    const body: CodeSuggestionRequest =
      await request.json();

    const {
      fileContent,
      cursorLine,
      cursorColumn,
      suggestionType,
      fileName,
    } = body;

    if (
      typeof fileContent !==
        "string" ||
      cursorLine < 0 ||
      cursorColumn < 0
    ) {
      return NextResponse.json(
        {
          error:
            "Invalid request",
        },
        {
          status: 400,
        }
      );
    }

    const context =
      analyzeCodeContext(
        fileContent,
        cursorLine,
        cursorColumn,
        fileName
      );

    const prompt = buildPrompt(
      context,
      suggestionType
    );

    const suggestion =
      await generateSuggestion(
        prompt
      );

    return NextResponse.json({
      suggestion,
      position:
        context.cursorPosition,
    });
  } catch (error: any) {
    console.error(
      "API Error:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Internal server error",
      },
      {
        status: 500,
      }
    );
  }
}

function analyzeCodeContext(
  content: string,
  line: number,
  column: number,
  fileName?: string
): CodeContext {
  const lines =
    content.split("\n");

  const currentLine =
    lines[line] || "";

  const radius = 8;

  const beforeContext =
    lines
      .slice(
        Math.max(
          0,
          line - radius
        ),
        line
      )
      .join("\n");

  const afterContext =
    lines
      .slice(
        line + 1,
        line + radius
      )
      .join("\n");

  return {
    language:
      detectLanguage(
        fileName
      ),

    framework:
      detectFramework(
        content
      ),

    beforeContext,

    currentLine,

    afterContext,

    cursorPosition: {
      line,
      column,
    },
  };
}

function buildPrompt(
  context: CodeContext,
  suggestionType: string
) {
  return `
You are a professional AI code completion engine.

Rules:
- Return ONLY code
- No markdown
- No explanations
- No backticks
- Keep indentation correct
- Continue naturally from cursor

Language:
${context.language}

Framework:
${context.framework}

Code:

${context.beforeContext}

${context.currentLine.substring(
    0,
    context.cursorPosition.column
  )}|CURSOR|${context.currentLine.substring(
    context.cursorPosition.column
  )}

${context.afterContext}

Task:
${suggestionType}

Completion:
`;
}

async function generateSuggestion(
  prompt: string
): Promise<string> {
  try {
    const controller =
      new AbortController();

    const timeout =
      setTimeout(() => {
        controller.abort();
      }, 30000);

    const response =
      await fetch(
        `${process.env.OLLAMA_API_URL}/api/generate`,
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/json",
          },

          signal:
            controller.signal,

          body: JSON.stringify({
            model:
              "qwen2.5-coder:1.5b",

            prompt,

            stream: false,

            options: {
              temperature: 0.2,
              num_predict: 80,
              top_p: 0.9,
            },
          }),
        }
      );

    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(
        `Ollama error: ${response.status}`
      );
    }

    const data =
      await response.json();

    let suggestion =
      data.response || "";

    suggestion = cleanSuggestion(
      suggestion
    );

    return suggestion;
  } catch (error) {
    console.error(
      "AI generation error:",
      error
    );

    return "";
  }
}

function cleanSuggestion(
  suggestion: string
) {
  if (
    suggestion.includes(
      "```"
    )
  ) {
    const match =
      suggestion.match(
        /```(?:\w+)?\n?([\s\S]*?)```/
      );

    suggestion = match
      ? match[1]
      : suggestion;
  }

  return suggestion
    .replace(
      /^Here.*$/gim,
      ""
    )
    .replace(
      /^Explanation.*$/gim,
      ""
    )
    .trim();
}

function detectLanguage(
  fileName?: string
) {
  if (!fileName) {
    return "TypeScript";
  }

  const ext = fileName
    .split(".")
    .pop()
    ?.toLowerCase();

  switch (ext) {
    case "ts":
    case "tsx":
      return "TypeScript";

    case "js":
    case "jsx":
      return "JavaScript";

    case "py":
      return "Python";

    case "java":
      return "Java";

    case "go":
      return "Go";

    default:
      return "TypeScript";
  }
}

function detectFramework(
  content: string
) {
  if (
    content.includes(
      "useState"
    ) ||
    content.includes(
      "useEffect"
    )
  ) {
    return "React";
  }

  if (
    content.includes(
      "next/"
    )
  ) {
    return "Next.js";
  }

  return "None";
}