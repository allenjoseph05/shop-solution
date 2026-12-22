import "server-only";

// The AI provider of Marketing's assistants: any OpenAI-compatible API (LLM_BASE_URL, LLM_API_KEY).

/** HTTPS, or a provider on this machine (a test double or an SSH tunnel). */
function isAllowed(value: string) {
  if (!URL.canParse(value)) return false;
  const { hostname, protocol } = new URL(value);
  const local = ["localhost", "127.0.0.1"].includes(hostname);
  return protocol === "https:" || (protocol === "http:" && local);
}

/** Sends one request to an operation of the provider. Null when it is not set up. */
export function postToAi(operation: "chat/completions" | "embeddings") {
  const { LLM_API_KEY, LLM_BASE_URL = "" } = process.env;
  if (!LLM_API_KEY || !isAllowed(LLM_BASE_URL)) return null;
  return (body: object, timeoutMs: number) =>
    fetch(`${LLM_BASE_URL.replace(/\/+$/, "")}/${operation}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${LLM_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
}
