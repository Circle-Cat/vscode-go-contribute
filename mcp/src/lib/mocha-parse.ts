export interface MochaFailure {
  title: string;
  error: string;
  stack?: string;
}

export interface MochaParsed {
  passed: number;
  failed: number;
  skipped: number;
  failures: MochaFailure[];
  parseError: boolean;
}

function extractJsonObject(raw: string): unknown | null {
  // Mocha may print warnings before/after the JSON. Find the first
  // balanced { ... } block that parses.
  const first = raw.indexOf("{");
  if (first < 0) return null;
  for (let depth = 0, i = first; i < raw.length; i++) {
    const c = raw[i];
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(raw.slice(first, i + 1));
        } catch {
          // Try the next opening brace.
          const next = raw.indexOf("{", first + 1);
          if (next < 0) return null;
          return extractJsonObject(raw.slice(next));
        }
      }
    }
  }
  return null;
}

export function parseMochaJson(raw: string): MochaParsed {
  const parsed = extractJsonObject(raw) as
    | { stats?: { passes?: number; failures?: number; pending?: number };
        failures?: { fullTitle?: string; title?: string; err?: { message?: string; stack?: string } }[]; }
    | null;
  if (!parsed || !parsed.stats) {
    return { passed: 0, failed: 0, skipped: 0, failures: [], parseError: true };
  }
  return {
    passed: parsed.stats.passes ?? 0,
    failed: parsed.stats.failures ?? 0,
    skipped: parsed.stats.pending ?? 0,
    failures: (parsed.failures ?? []).map((f) => ({
      title: f.fullTitle ?? f.title ?? "(no title)",
      error: f.err?.message ?? "(no message)",
      stack: f.err?.stack,
    })),
    parseError: false,
  };
}
