import path from "node:path";

export function resolveInsideRoot(rootDir: string, userPath: string): string | null {
  const target = path.resolve(rootDir, userPath);
  const normalizedRoot = path.resolve(rootDir);
  const rel = path.relative(normalizedRoot, target);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return null;
  }
  return target;
}
