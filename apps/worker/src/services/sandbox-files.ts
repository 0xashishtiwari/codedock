import { PassThrough } from "node:stream";
import type { SandboxFileEntry, SandboxFileJobData } from "../queues/sandbox.js";
import { getContainer } from "../docker/docker.runtime.js";

const WORKSPACE_ROOT = "/workspace";
const MAX_FILE_BYTES = 1_000_000;
const MAX_TRANSFER_BYTES = 10_000_000;
const MAX_LIST_ENTRIES = 1_000;
const MAX_LIST_OUTPUT_BYTES = 2_000_000;

const safePathScript = `
fail() { printf '%s' "$1" >&2; exit "$2"; }
resolve_path() {
  target=${WORKSPACE_ROOT}
  [ ! -L "$target" ] || return 3
  [ -d "$target" ] || return 4
  rest=$1
  while [ -n "$rest" ]; do
    component=\${rest%%/*}
    if [ "$rest" = "$component" ]; then rest=; else rest=\${rest#*/}; fi
    [ -n "$component" ] && [ "$component" != "." ] && [ "$component" != ".." ] || return 2
    target="$target/$component"
    [ ! -L "$target" ] || return 3
  done
  printf '%s' "$target"
}
target=$(resolve_path "$1") || fail "Invalid path or symbolic link" "$?"
`;

const runExec = async (
  containerId: string,
  script: string,
  args: string[],
  input: Buffer | undefined,
  maxOutputBytes: number,
) => {
  const container = getContainer(containerId);
  const exec = await container.exec({
    Cmd: ["/bin/sh", "-c", script, "codedock-files", ...args],
    AttachStdin: input !== undefined,
    AttachStdout: true,
    AttachStderr: true,
    Tty: false,
    WorkingDir: WORKSPACE_ROOT,
  });
  const stream = await exec.start({
    hijack: true,
    stdin: input !== undefined,
  });
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  const stdoutChunks: Buffer[] = [];
  const stderrChunks: Buffer[] = [];
  let outputBytes = 0;
  let outputTruncated = false;

  const collect = (chunks: Buffer[], chunk: Buffer | string) => {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    const remaining = maxOutputBytes - outputBytes;
    if (remaining > 0) {
      const captured = data.subarray(0, remaining);
      chunks.push(captured);
      outputBytes += captured.length;
    }
    if (data.length > remaining) outputTruncated = true;
  };
  stdout.on("data", (chunk: Buffer | string) => collect(stdoutChunks, chunk));
  stderr.on("data", (chunk: Buffer | string) => collect(stderrChunks, chunk));
  container.modem.demuxStream(stream, stdout, stderr);

  const completion = new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    stream.once("end", finish);
    stream.once("close", finish);
    stream.once("error", (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
  });

  if (input !== undefined) stream.end(input);
  await completion;
  const inspection = await exec.inspect();

  return {
    stdout: Buffer.concat(stdoutChunks),
    stderr: Buffer.concat(stderrChunks),
    exitCode: inspection.ExitCode,
    outputTruncated,
  };
};

const execute = async (
  containerId: string,
  script: string,
  args: string[],
  input?: Buffer,
  maxOutputBytes = MAX_FILE_BYTES,
) => {
  const result = await runExec(containerId, script, args, input, maxOutputBytes);
  if (result.outputTruncated) {
    throw new Error("Sandbox file operation output exceeded its size limit");
  }
  if (result.exitCode !== 0) {
    const message = result.stderr.toString("utf8").trim();
    throw new Error(message || "Sandbox file operation failed");
  }
  return result.stdout;
};

const validateRelativePath = (path: string, allowRoot = false) => {
  if (
    Buffer.byteLength(path, "utf8") > 1_024 ||
    path.startsWith("/") ||
    path.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(path) ||
    (!allowRoot && path.length === 0) ||
    (path.length > 0 &&
      path.split("/").some((part) => part.length === 0 || part === "." || part === ".."))
  ) {
    throw new Error("Invalid sandbox file path");
  }

  return path;
};

const validateName = (name: string) => {
  if (
    !name ||
    Buffer.byteLength(name, "utf8") > 255 ||
    name === "." ||
    name === ".." ||
    name.includes("/") ||
    name.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(name)
  ) {
    throw new Error("Invalid file name");
  }
  return name;
};

const getParentPath = (path: string) => {
  const separator = path.lastIndexOf("/");
  return separator < 0 ? "" : path.slice(0, separator);
};

const scripts = {
  list: `${safePathScript}
[ -d "$target" ] || fail "Folder not found" 4
count=0
for entry in "$target"/* "$target"/.[!.]* "$target"/..?*; do
  [ -e "$entry" ] || [ -L "$entry" ] || continue
  count=$((count + 1))
  [ "$count" -le ${MAX_LIST_ENTRIES} ] || fail "Folder contains too many entries" 7
  name=\${entry##*/}
  encoded=$(printf '%s' "$name" | base64 | tr -d '\\r\\n')
  if [ -L "$entry" ]; then
    type=symlink
    size=0
  elif [ -d "$entry" ]; then
    type=directory
    size=0
  else
    type=file
    size=$(wc -c < "$entry" 2>/dev/null) || size=0
    size=$(printf '%s' "$size" | tr -d '[:space:]')
  fi
  printf '%s\\t%s\\t%s\\n' "$type" "$size" "$encoded"
done`,
  read: `${safePathScript}
[ -f "$target" ] || fail "File not found" 4
[ ! -L "$target" ] || fail "Symbolic links are not supported" 3
size=$(wc -c < "$target" 2>/dev/null | tr -d '[:space:]') || fail "Could not read file" 1
[ "$size" -le ${MAX_FILE_BYTES} ] || fail "File is too large to edit" 6
cat "$target"`,
  download: `${safePathScript}
[ -f "$target" ] || fail "File not found" 4
[ ! -L "$target" ] || fail "Symbolic links are not supported" 3
size=$(wc -c < "$target" 2>/dev/null | tr -d '[:space:]') || fail "Could not read file" 1
[ "$size" -le ${MAX_TRANSFER_BYTES} ] || fail "File is too large to download" 6
base64 "$target" | tr -d '\\r\\n'`,
  write: `${safePathScript}
[ -d "$target" ] && fail "A folder already exists at this path" 5
parent=\${target%/*}
[ -d "$parent" ] || fail "Parent folder not found" 4
tmp=$(mktemp "$parent/.codedock-write.XXXXXX") || fail "Could not prepare file" 1
if ! cat > "$tmp"; then rm -f "$tmp"; fail "Could not write file" 1; fi
mv -f "$tmp" "$target" || { rm -f "$tmp"; fail "Could not save file" 1; }`,
  create: `${safePathScript}
[ ! -e "$target" ] && [ ! -L "$target" ] || fail "An item already exists at this path" 5
parent=\${target%/*}
[ -d "$parent" ] || fail "Parent folder not found" 4
case "$2" in
  file) (set -C; : > "$target") || fail "Could not create file" 1 ;;
  directory) mkdir "$target" || fail "Could not create folder" 1 ;;
  *) fail "Invalid item type" 2 ;;
esac`,
  delete: `${safePathScript}
[ "$target" != "${WORKSPACE_ROOT}" ] || fail "The workspace root cannot be deleted" 2
[ -e "$target" ] && [ ! -L "$target" ] || fail "Item not found" 4
rm -rf "$target" || fail "Could not delete item" 1`,
  rename: `${safePathScript}
[ "$target" != "${WORKSPACE_ROOT}" ] || fail "The workspace root cannot be renamed" 2
[ -e "$target" ] && [ ! -L "$target" ] || fail "Item not found" 4
new_target=$(resolve_path "$2") || fail "Invalid path or symbolic link" "$?"
[ "$target" != "$new_target" ] || fail "The new path must be different" 2
[ ! -e "$new_target" ] && [ ! -L "$new_target" ] || fail "An item already exists at this path" 5
case "$new_target/" in "$target/"*) fail "Invalid path: a folder cannot be moved into itself" 2 ;; esac
parent=\${new_target%/*}
[ -d "$parent" ] || fail "Parent folder not found" 4
mv "$target" "$new_target" || fail "Could not rename item" 1`,
};

const fileNameFromPath = (path: string) => path.slice(path.lastIndexOf("/") + 1);

const listFiles = async (containerId: string, path: string) => {
  const output = await execute(
    containerId,
    scripts.list,
    [validateRelativePath(path, true)],
    undefined,
    MAX_LIST_OUTPUT_BYTES,
  );
  const entries: SandboxFileEntry[] = output
    .toString("utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [type, size, encodedName] = line.split("\t");
      const name = Buffer.from(encodedName, "base64").toString("utf8");
      const entryPath = path ? `${path}/${name}` : name;
      return {
        name,
        path: entryPath,
        type: type as SandboxFileEntry["type"],
        size: Number(size) || 0,
      };
    });

  entries.sort((left, right) => {
    if (left.type === "directory" && right.type !== "directory") return -1;
    if (left.type !== "directory" && right.type === "directory") return 1;
    return left.name.localeCompare(right.name);
  });

  return entries;
};

type PathResult = { path: string };
type DownloadResult = { fileName: string; contentBase64: string };

export function runSandboxFileOperation(
  containerId: string,
  data: Extract<SandboxFileJobData, { operation: "list" }>,
): Promise<SandboxFileEntry[]>;
export function runSandboxFileOperation(
  containerId: string,
  data: Extract<SandboxFileJobData, { operation: "read" }>,
): Promise<string>;
export function runSandboxFileOperation(
  containerId: string,
  data: Extract<SandboxFileJobData, { operation: "download" }>,
): Promise<DownloadResult>;
export function runSandboxFileOperation(
  containerId: string,
  data: Extract<
    SandboxFileJobData,
    { operation: "write" | "create" | "delete" | "rename" | "upload" }
  >,
): Promise<PathResult>;
export async function runSandboxFileOperation(
  containerId: string,
  data: SandboxFileJobData,
): Promise<SandboxFileEntry[] | string | DownloadResult | PathResult> {
  switch (data.operation) {
    case "list":
      return listFiles(containerId, data.path);
    case "read":
      return (
        await execute(containerId, scripts.read, [
          validateRelativePath(data.path),
        ])
      ).toString("utf8");
    case "download": {
      const path = validateRelativePath(data.path);
      const output = await execute(
        containerId,
        scripts.download,
        [path],
        undefined,
        Math.ceil((MAX_TRANSFER_BYTES * 4) / 3) + 32,
      );
      return {
        fileName: fileNameFromPath(path),
        contentBase64: output.toString("ascii"),
      }
    }
    case "write": {
      const path = validateRelativePath(data.path);
      if (Buffer.byteLength(data.content, "utf8") > MAX_FILE_BYTES) {
        throw new Error("File is too large to edit");
      }
      await execute(
        containerId,
        scripts.write,
        [path],
        Buffer.from(data.content, "utf8"),
      );
      return { path };
    }
    case "create": {
      const path = validateRelativePath(data.path);
      await execute(containerId, scripts.create, [path, data.entryType]);
      return { path };
    }
    case "delete": {
      const path = validateRelativePath(data.path);
      await execute(containerId, scripts.delete, [path]);
      return { path };
    }
    case "rename": {
      const path = validateRelativePath(data.path);
      const newPath = validateRelativePath(data.newPath);
      await execute(containerId, scripts.rename, [path, newPath]);
      return { path: newPath };
    }
    case "upload": {
      const directory = validateRelativePath(data.path, true);
      const fileName = validateName(data.fileName);
      const content = Buffer.from(data.contentBase64, "base64");
      if (content.length > MAX_TRANSFER_BYTES) {
        throw new Error("File is too large to upload");
      }
      const path = directory ? `${directory}/${fileName}` : fileName;
      await execute(
        containerId,
        scripts.write,
        [validateRelativePath(path)],
        content,
        MAX_TRANSFER_BYTES,
      );
      return { path };
    }
  }
};

export const sandboxFileOperationLimits = {
  maxFileBytes: MAX_FILE_BYTES,
  maxTransferBytes: MAX_TRANSFER_BYTES,
};
