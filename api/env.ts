export function env(name: string): string | undefined {
  const proc = (globalThis as Record<string, unknown>).process
  if (
    typeof proc === "object" &&
    proc !== null &&
    typeof (proc as Record<string, unknown>).env === "object"
  ) {
    return (
      (proc as Record<string, unknown>).env as Record<
        string,
        string | undefined
      >
    )[name]
  }
  return undefined
}

export function isProductionRuntime(): boolean {
  if (env("NODE_ENV") === "production") return true
  if (env("CONTEXT") === "production") return true
  return Boolean(env("NETLIFY"))
}

export function parseIntEnv(name: string, fallback: number): number {
  const raw = env(name)
  if (!raw) return fallback
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed <= 0) return fallback
  return parsed
}
