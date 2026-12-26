/** Yields the payload of each `data:` line. Used on the server (provider) and in the browser (our proxy). */
export async function* sseData(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() + "\n" : decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) if (line.startsWith("data:")) yield line.slice(5).trim();
      if (done) return;
    }
  } finally { reader.cancel().catch(() => {}); }
}

/** Server response that emits one SSE event per `send` call. */
export function sseResponse(run: (send: (data: unknown) => void) => Promise<void>) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (d: unknown) => { try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(d)}\n\n`)); } catch { /* client left */ } };
      await run(send);
      try { controller.close(); } catch { /* already cancelled */ }
    },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
