export class OpenRouterError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "OpenRouterError";
    this.status = status;
  }
}

export interface ChatMessage {
  role: string;
  content: string;
}

type FetchFn = typeof fetch;

interface StreamChatOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  signal?: AbortSignal;
  fetchFn?: FetchFn;
}

interface UpstreamErrorPayload {
  error?: { message?: string; code?: number | string };
}

interface UpstreamChunk {
  choices?: { delta?: { content?: string } }[];
  error?: { message?: string; code?: number | string };
}

function handleDataPayload(data: string): string | null {
  if (data === "[DONE]") return null;
  let parsed: UpstreamChunk;
  try {
    parsed = JSON.parse(data) as UpstreamChunk;
  } catch {
    return null;
  }
  if (parsed.error) {
    const status =
      typeof parsed.error.code === "number" ? parsed.error.code : 502;
    throw new OpenRouterError(
      parsed.error.message ?? "OpenRouter stream error",
      status,
    );
  }
  return parsed.choices?.[0]?.delta?.content ?? null;
}

/**
 * Parse an OpenAI-style SSE chat-completions stream, yielding text deltas.
 * Lines may arrive split across network chunks; keep-alive comments and
 * blank lines are ignored, `[DONE]` terminates, error payloads throw.
 */
export async function* parseChatCompletionStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  // Providers vary between LF and CRLF framing; accept both (and bare CR)
  // event separators, including separators split across network chunks.
  const separatorPattern = /\r\n\r\n|\n\n|\r\r/;

  const drain = function* (flush: boolean): Generator<string> {
    for (;;) {
      const separator = separatorPattern.exec(buffer);
      const separatorIndex = separator?.index ?? -1;
      const separatorLength = separator?.[0].length ?? 0;
      if (separatorIndex < 0) {
        if (!flush) return;
        if (buffer.trim() === "") return;
        // Final unterminated event: consume it as one block below.
      }
      const block =
        separatorIndex >= 0 ? buffer.slice(0, separatorIndex) : buffer;
      buffer =
        separatorIndex >= 0
          ? buffer.slice(separatorIndex + separatorLength)
          : "";
      for (const line of block.split(/\r\n|\n|\r/)) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") return;
        const content = handleDataPayload(data);
        if (content) yield content;
      }
      if (separatorIndex < 0) return;
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      yield* drain(false);
    }
    buffer += decoder.decode();
    yield* drain(true);
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Reader may already be released by the runtime on stream end.
    }
  }
}

export async function streamChatCompletion(
  options: StreamChatOptions,
): Promise<AsyncGenerator<string>> {
  const fetchFn = options.fetchFn ?? fetch;
  const response = await fetchFn(
    `${options.baseUrl.replace(/\/+$/, "")}/chat/completions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: options.model,
        messages: options.messages,
        stream: true,
        max_tokens: options.maxTokens,
        temperature: 0.2,
        // Free reasoning models can spend the whole budget thinking and
        // emit no content; low effort keeps answers short and visible.
        reasoning: { effort: "low" },
      }),
      ...(options.signal ? { signal: options.signal } : {}),
    },
  );

  if (!response.ok || !response.body) {
    let message = `OpenRouter request failed (${response.status})`;
    try {
      const payload = (await response.json()) as UpstreamErrorPayload;
      if (payload.error?.message) message = payload.error.message;
    } catch {
      // Non-JSON error body: keep the status-based message.
    }
    throw new OpenRouterError(message, response.status);
  }

  return parseChatCompletionStream(response.body);
}
