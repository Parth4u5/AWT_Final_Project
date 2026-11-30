import { renderToString } from "react-dom/server";
import type { EntryContext } from "react-router";
import { ServerRouter } from "react-router";

export default function handleRequest(
  request: Request,
  status: number,
  headers: Headers,
  context: EntryContext,
): Response {
  const html = renderToString(
    <ServerRouter context={context} url={request.url} />,
  );
  headers.set("Content-Type", "text/html");
  return new Response(`<!doctype html><html>${html}</html>`, {
    status,
    headers,
  });
}
