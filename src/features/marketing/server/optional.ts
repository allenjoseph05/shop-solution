import "server-only";

/** Null when it fails. Only the error's name is logged, never customer data. */
export async function optional<T>(what: string, load: () => Promise<T>) {
  try {
    return await load();
  } catch (error) {
    console.error(
      `[marketing] ${what} failed for a campaign`,
      error instanceof Error ? error.name : "UnknownError",
    );
    return null;
  }
}
