import {
  NextRequest,
  NextResponse,
} from "next/server";

interface ChatMessage {
  role:
    | "user"
    | "assistant";
  content: string;
}

interface ChatRequest {
  message: string;
  history: ChatMessage[];
}

async function generateAIResponse(
  messages: ChatMessage[]
): Promise<string> {
  const systemPrompt = `
You are a professional AI coding assistant.

You help developers with:
- Debugging
- Explaining code
- Writing clean code
- Optimizing performance
- Fixing errors
- Architecture guidance

Rules:
- Be concise
- Give practical answers
- Use markdown for code
- Never explain unnecessarily
`;

  const prompt = [
    {
      role: "system",
      content: systemPrompt,
    },
    ...messages,
  ]
    .map(
      (msg) =>
        `${msg.role}: ${msg.content}`
    )
    .join("\n\n");

  try {
    const controller =
      new AbortController();

    const timeout =
      setTimeout(() => {
        controller.abort();
      }, 60000);

   const response = await fetch(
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
              temperature: 0.5,
              num_predict: 600,
              top_p: 0.9,
            },
          }),
        }
      );

    clearTimeout(timeout);

    if (!response.ok) {
      const errorText =
        await response.text();

      console.error(
        "Ollama Error:",
        errorText
      );

      throw new Error(
        `Ollama request failed: ${response.status}`
      );
    }

    const data =
      await response.json();

    if (!data.response) {
      console.error(
        "Invalid Ollama response:",
        data
      );

      throw new Error(
        "No response from Ollama"
      );
    }

    return data.response.trim();
  } catch (error) {
    console.error(
      "AI generation error:",
      error
    );

    return "Sorry, AI is currently unavailable.";
  }
}

export async function POST(
  req: NextRequest
) {
  try {
    const body: ChatRequest =
      await req.json();

    const {
      message,
      history = [],
    } = body;

    if (
      !message ||
      typeof message !==
        "string"
    ) {
      return NextResponse.json(
        {
          error:
            "Message is required",
        },
        {
          status: 400,
        }
      );
    }

    const validHistory =
      Array.isArray(history)
        ? history.filter(
            (msg) =>
              msg &&
              typeof msg ===
                "object" &&
              typeof msg.role ===
                "string" &&
              typeof msg.content ===
                "string" &&
              [
                "user",
                "assistant",
              ].includes(msg.role)
          )
        : [];

    const recentHistory =
      validHistory.slice(-8);

    const messages: ChatMessage[] =
      [
        ...recentHistory,
        {
          role: "user",
          content: message,
        },
      ];

    const aiResponse =
      await generateAIResponse(
        messages
      );

    return NextResponse.json({
      response: aiResponse,

      model:
        "qwen2.5-coder:1.5b",

      timestamp:
        new Date().toISOString(),
    });
  } catch (error) {
    console.error(
      "Chat API Error:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to generate AI response",

        details:
          error instanceof Error
            ? error.message
            : "Unknown error",
      },
      {
        status: 500,
      }
    );
  }
}