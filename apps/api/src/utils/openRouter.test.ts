import { describe, expect, it, vi } from "vitest";

import {
  OpenRouterError,
  parseChatCompletionStream,
  streamChatCompletion,
} from "./openRouter.js";

function sseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(gen: AsyncGenerator<string>): Promise<string> {
  let out = "";
  for await (const piece of gen) out += piece;
  return out;
}

describe("parseChatCompletionStream", () => {
  it("yields delta content across chunk boundaries until [DONE]", async () => {
    const gen = parseChatCompletionStream(
      sseStream([
        'data: {"choices":[{"delta":{"content":"Hel',
        'lo"}}]}\n\ndata: {"choices":[{"delta":{"content":" world"}}]}\n\n',
        "data: [DONE]\n\n",
      ]),
    );
    await expect(collect(gen)).resolves.toBe("Hello world");
  });

  it("parses CRLF-framed events split across chunk boundaries", async () => {
    const gen = parseChatCompletionStream(
      sseStream([
        'data: {"choices":[{"delta":{"content":"Hel',
        'lo"}}]}\r',
        '\n\r\ndata: {"choices":[{"delta":{"content":" world"}}]}\r\n\r\n',
        "data: [DONE]\r\n\r\n",
      ]),
    );
    await expect(collect(gen)).resolves.toBe("Hello world");
  });

  it("yields a final unterminated event at EOF", async () => {
    const gen = parseChatCompletionStream(
      sseStream(['data: {"choices":[{"delta":{"content":"tail"}}]}']),
    );
    await expect(collect(gen)).resolves.toBe("tail");
  });

  it("throws OpenRouterError on a mid-stream error payload", async () => {
    const gen = parseChatCompletionStream(
      sseStream([
        'data: {"choices":[{"delta":{"content":"part"}}]}\n\n',
        'data: {"error":{"message":"overloaded","code":429}}\n\n',
      ]),
    );
    await expect(collect(gen)).rejects.toMatchObject({
      name: "OpenRouterError",
      status: 429,
    });
  });
});

describe("streamChatCompletion", () => {
  it("posts to the OpenRouter chat endpoint with auth and stream=true", async () => {
    const fetchFn = vi.fn(
      async () =>
        new Response(
          sseStream([
            'data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\n\n',
          ]),
          { status: 200 },
        ),
    );

    const gen = await streamChatCompletion({
      baseUrl: "https://openrouter.ai/api/v1",
      apiKey: "sk-or-test",
      model: "nvidia/nemotron-3-ultra-550b-a55b:free",
      messages: [{ role: "user", content: "hi" }],
      maxTokens: 700,
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    await expect(collect(gen)).resolves.toBe("Hi");
    const [url, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer sk-or-test",
    });
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.stream).toBe(true);
    expect(body.model).toBe("nvidia/nemotron-3-ultra-550b-a55b:free");
    expect(body.max_tokens).toBe(700);
  });

  it("maps non-200 responses to OpenRouterError with the upstream message", async () => {
    const fetchFn = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            error: { message: "Provider rate limited", code: 429 },
          }),
          { status: 429, headers: { "content-type": "application/json" } },
        ),
    );
    await expect(
      streamChatCompletion({
        baseUrl: "https://openrouter.ai/api/v1",
        apiKey: "sk-or-test",
        model: "x",
        messages: [],
        maxTokens: 10,
        fetchFn: fetchFn as unknown as typeof fetch,
      }),
    ).rejects.toBeInstanceOf(OpenRouterError);
    await expect(
      streamChatCompletion({
        baseUrl: "https://openrouter.ai/api/v1",
        apiKey: "sk-or-test",
        model: "x",
        messages: [],
        maxTokens: 10,
        fetchFn: fetchFn as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/rate limited/i);
  });
});
