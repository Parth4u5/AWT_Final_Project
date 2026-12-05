import { PassThrough, Readable } from "node:stream";

import { renderToPipeableStream } from "react-dom/server";
import type { EntryContext } from "react-router";
import { ServerRouter } from "react-router";

const ABORT_DELAY_MS = 5_000;

/**
 * Streaming SSR entry.
 *
 * `renderToString` must never be used here: React Router wraps deferred
 * data in a Suspense boundary (`StreamTransfer`), and `renderToString`
 * aborts on Suspense. The abort left `__reactRouterContext.stream` open
 * forever, so the client router waited indefinitely and no page ever
 * became interactive. `renderToPipeableStream` is the supported API.
 */
export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    let shellRendered = false;

    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={routerContext} url={request.url} />,
      {
        onShellReady() {
          shellRendered = true;
          const body = new PassThrough();
          responseHeaders.set("Content-Type", "text/html");
          resolve(
            new Response(Readable.toWeb(body) as ReadableStream<Uint8Array>, {
              headers: responseHeaders,
              status: responseStatusCode,
            }),
          );
          pipe(body);
        },
        onAllReady() {
          // Stream finished on its own; nothing to do.
        },
        onError(error) {
          if (shellRendered) {
            console.error(error);
          } else {
            reject(error instanceof Error ? error : new Error(String(error)));
          }
        },
      },
    );

    setTimeout(abort, ABORT_DELAY_MS);
  });
}
