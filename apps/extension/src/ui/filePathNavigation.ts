import type { LogFileEntry } from "@server-log-console/shared";

/** Resolve typed paths on the remote POSIX host. Backslashes remain literal until lookup proves otherwise. */
export function resolveTypedPath(value: string, currentDirectory: string): string {
  const input = value.trim();
  const combined = input.startsWith("/") ? input : `${currentDirectory || "/"}/${input}`;
  const parts: string[] = [];
  for (const part of combined.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return `/${parts.join("/")}`;
}

export function splitPathTarget(path: string): { parent: string; name: string } {
  const slash = path.lastIndexOf("/");
  return { parent: slash <= 0 ? "/" : path.slice(0, slash), name: path.slice(slash + 1) };
}

export function typedPathCandidates(value: string, currentDirectory: string): string[] {
  const raw = resolveTypedPath(value, currentDirectory);
  if (!raw.includes("\\")) return [raw];
  const corrected = resolveTypedPath(raw.replace(/\\+/g, "/"), currentDirectory);
  return corrected === raw ? [raw] : [raw, corrected];
}

/** A readdir of the parent works on both direct SSH and JumpServer SFTP. */
export async function findTypedPath(
  value: string,
  currentDirectory: string,
  list: (parent: string) => Promise<{ entries: LogFileEntry[] }>,
): Promise<{ path: string; entry: LogFileEntry | null } | null> {
  const candidates = typedPathCandidates(value, currentDirectory);
  const listings = new Map<string, LogFileEntry[]>();
  for (const path of candidates) {
    if (path === "/") return { path, entry: null };
    const { parent, name } = splitPathTarget(path);
    try {
      let entries = listings.get(parent);
      if (!entries) {
        entries = (await list(parent)).entries;
        listings.set(parent, entries);
      }
      const entry = entries.find((item) => item.name === name);
      if (entry) return { path: entry.path, entry };
    } catch (error) {
      if (path === candidates[candidates.length - 1]) throw error;
    }
  }
  return null;
}
