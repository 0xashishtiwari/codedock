"use client";

import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Command,
  Download,
  File,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  RefreshCw,
  Search,
  TerminalSquare,
  Trash2,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { moveLineDown, moveLineUp } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { basicSetup } from "codemirror";
import CodeMirror, {
  EditorView,
  keymap,
  type Extension,
  type ReactCodeMirrorRef,
  type ViewUpdate,
} from "@uiw/react-codemirror";
import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

import { ConfirmDialog } from "@/components/landing/chaiui/ui/confirm-dialog";
import { SandboxActions } from "@/components/sandboxes/sandbox-actions";
import {
  SandboxTerminal,
  type TerminalConnectionState,
} from "@/components/sandboxes/sandbox-terminal";
import type { Sandbox } from "@/lib/projects";

interface SandboxWorkspaceProps {
  sandbox: Sandbox;
  projectName: string | null;
  projectHref: string;
}

interface FileEntry {
  name: string;
  path: string;
  type: "file" | "directory" | "symlink";
  size: number;
}

interface OpenFile {
  path: string;
  content: string;
  savedContent: string;
}

interface ApiPayload<T> {
  data?: T;
  message?: string;
}

interface ContextMenuState {
  x: number;
  y: number;
  path: string;
  type: FileEntry["type"] | "root";
}

interface WorkspaceCommand {
  id: string;
  label: string;
  shortcut?: string;
  run: () => void;
}

type CreateKind = "file" | "directory";
type PaletteMode = "commands" | "files";
type ResizeMode = "explorer" | "terminal" | null;

const editorTheme = EditorView.theme(
  {
    "&": {
      height: "100%",
      backgroundColor: "#0b0b0b",
      color: "#f5f5f4",
    },
    ".cm-scroller": {
      fontFamily: '"Geist Mono Variable", "Geist Mono", monospace',
      fontSize: "13px",
      lineHeight: "1.65",
      overflow: "auto",
    },
    ".cm-content": {
      padding: "14px 0",
      caretColor: "#ffedd5",
    },
    ".cm-line": {
      padding: "0 16px",
    },
    ".cm-gutters": {
      backgroundColor: "#0b0b0b",
      color: "#666666",
      border: "none",
      borderRight: "1px solid rgba(255,255,255,.07)",
      minWidth: "48px",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      padding: "0 12px 0 8px",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "rgba(255,255,255,.035)",
      color: "#d6d3d1",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(255,255,255,.025)",
    },
    ".cm-cursor": {
      borderLeftColor: "#ffedd5",
    },
    ".cm-selectionBackground, ::selection": {
      backgroundColor: "rgba(255,237,213,.18) !important",
    },
    ".cm-focused .cm-selectionBackground": {
      backgroundColor: "rgba(255,237,213,.2) !important",
    },
    ".cm-foldPlaceholder": {
      color: "#a3a3a3",
      backgroundColor: "#171717",
      border: "1px solid rgba(255,255,255,.12)",
    },
    ".cm-tooltip": {
      backgroundColor: "#171717",
      color: "#f5f5f4",
      border: "1px solid rgba(255,255,255,.12)",
    },
  },
  { dark: true },
);

const editorHighlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.keyword, color: "#ffedd5" },
    { tag: [tags.name, tags.variableName], color: "#e7e5e4" },
    { tag: [tags.function(tags.variableName), tags.definition(tags.variableName)], color: "#f5f5f4" },
    { tag: [tags.string, tags.special(tags.string)], color: "#b7c8a4" },
    { tag: [tags.number, tags.bool, tags.null], color: "#d8c8a8" },
    { tag: [tags.comment, tags.lineComment, tags.blockComment], color: "#737373", fontStyle: "italic" },
    { tag: [tags.operator, tags.punctuation, tags.bracket], color: "#a8a29e" },
    { tag: [tags.typeName, tags.className, tags.namespace], color: "#d6d3d1" },
    { tag: tags.invalid, color: "#fca5a5", textDecoration: "underline" },
  ]),
);

const iconButtonClass =
  "inline-flex size-7 shrink-0 items-center justify-center text-neutral-400 transition-colors hover:bg-white/5 hover:text-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100";

const encodePath = (path: string) => encodeURIComponent(path);

function parentPath(path: string) {
  const separator = path.lastIndexOf("/");
  return separator < 0 ? "" : path.slice(0, separator);
}

function baseName(path: string) {
  return path.slice(path.lastIndexOf("/") + 1);
}

function isWithinPath(path: string, parent: string) {
  return path === parent || path.startsWith(`${parent}/`);
}

function replacePathPrefix(path: string, oldPrefix: string, newPrefix: string) {
  return path === oldPrefix
    ? newPrefix
    : `${newPrefix}${path.slice(oldPrefix.length)}`;
}

function formatBytes(bytes: number) {
  if (bytes < 1_000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

async function getApiError(response: Response) {
  const payload = (await response.json().catch(() => null)) as
    | ApiPayload<unknown>
    | null;
  return payload?.message ?? `Request failed (${response.status})`;
}

function languageExtensions(path: string): Extension[] {
  const extension = baseName(path).split(".").pop()?.toLowerCase();
  if (["js", "jsx", "mjs", "cjs"].includes(extension ?? "")) {
    return [javascript({ jsx: true })];
  }
  if (["ts", "tsx", "mts", "cts"].includes(extension ?? "")) {
    return [javascript({ jsx: true, typescript: true })];
  }
  if (extension === "json" || extension === "jsonc") return [json()];
  if (["css", "scss", "less"].includes(extension ?? "")) return [css()];
  if (["html", "htm", "xml", "svg"].includes(extension ?? "")) return [html()];
  if (["md", "mdx"].includes(extension ?? "")) return [markdown()];
  if (["py", "pyw"].includes(extension ?? "")) return [python()];
  return [];
}

export function SandboxWorkspace({
  sandbox,
  projectName,
  projectHref,
}: SandboxWorkspaceProps) {
  const sandboxId = sandbox.id;
  const sandboxName = sandbox.name;
  const canEdit = sandbox.status === "RUNNING";
  const [entriesByFolder, setEntriesByFolder] = React.useState<
    Record<string, FileEntry[]>
  >({});
  const [expandedFolders, setExpandedFolders] = React.useState<Set<string>>(
    () => new Set([""]),
  );
  const [loadingFolders, setLoadingFolders] = React.useState<Set<string>>(
    () => new Set(),
  );
  const [openFiles, setOpenFiles] = React.useState<OpenFile[]>([]);
  const [activePath, setActivePath] = React.useState<string | null>(null);
  const [selectedPath, setSelectedPath] = React.useState<string | null>(null);
  const [currentFolder, setCurrentFolder] = React.useState("");
  const [createKind, setCreateKind] = React.useState<CreateKind | null>(null);
  const [newName, setNewName] = React.useState("");
  const [renamePath, setRenamePath] = React.useState<string | null>(null);
  const [renameName, setRenameName] = React.useState("");
  const [confirmDeletePath, setConfirmDeletePath] = React.useState<string | null>(
    null,
  );
  const [busyOperation, setBusyOperation] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [explorerOpen, setExplorerOpen] = React.useState(true);
  const [explorerWidth, setExplorerWidth] = React.useState(240);
  const [terminalHeight, setTerminalHeight] = React.useState(240);
  const [terminalOpen, setTerminalOpen] = React.useState(true);
  const [terminalMaximized, setTerminalMaximized] = React.useState(false);
  const [terminalConnection, setTerminalConnection] =
    React.useState<TerminalConnectionState>("unavailable");
  const [resizeMode, setResizeMode] = React.useState<ResizeMode>(null);
  const [paletteMode, setPaletteMode] = React.useState<PaletteMode | null>(null);
  const [paletteQuery, setPaletteQuery] = React.useState("");
  const [paletteIndex, setPaletteIndex] = React.useState(0);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [replaceOpen, setReplaceOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [replaceQuery, setReplaceQuery] = React.useState("");
  const [contextMenu, setContextMenu] =
    React.useState<ContextMenuState | null>(null);
  const [cursorPosition, setCursorPosition] = React.useState({
    line: 1,
    column: 1,
  });
  const uploadInput = React.useRef<HTMLInputElement>(null);
  const editorRef = React.useRef<ReactCodeMirrorRef>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const paletteInputRef = React.useRef<HTMLInputElement>(null);
  const workspaceRef = React.useRef<HTMLElement>(null);
  const editor = openFiles.find((file) => file.path === activePath) ?? null;
  const selectedEntry =
    Object.values(entriesByFolder)
      .flat()
      .find((entry) => entry.path === selectedPath) ?? null;
  const hasUnsavedChanges = openFiles.some(
    (file) => file.content !== file.savedContent,
  );

  const refreshFolder = React.useCallback(
    async (path: string) => {
      setLoadingFolders((current) => new Set(current).add(path));
      try {
        const response = await fetch(
          `/api/sandboxes/${encodeURIComponent(sandboxId)}/files?path=${encodePath(path)}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error(await getApiError(response));
        const payload = (await response.json()) as ApiPayload<{
          entries: FileEntry[];
        }>;
        const entries = payload.data?.entries;
        if (!Array.isArray(entries)) {
          throw new Error("The file service returned an invalid folder listing.");
        }
        setEntriesByFolder((current) => ({
          ...current,
          [path]: entries,
        }));
        return true;
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load this folder.",
        );
        return false;
      } finally {
        setLoadingFolders((current) => {
          const next = new Set(current);
          next.delete(path);
          return next;
        });
      }
    },
    [sandboxId],
  );

  React.useEffect(() => {
    if (sandbox.status === "RUNNING") void refreshFolder("");
  }, [refreshFolder, sandbox.status]);

  React.useEffect(() => {
    setTerminalHeight(
      Math.max(120, Math.round((window.innerHeight - 64) * 0.3)),
    );
    if (window.innerWidth < 768) setExplorerOpen(false);
  }, []);

  React.useEffect(() => {
    if (hasUnsavedChanges) {
      const onBeforeUnload = (event: BeforeUnloadEvent) => {
        event.preventDefault();
        event.returnValue = "";
      };
      window.addEventListener("beforeunload", onBeforeUnload);
      return () => window.removeEventListener("beforeunload", onBeforeUnload);
    }
  }, [hasUnsavedChanges]);

  React.useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  React.useEffect(() => {
    if (paletteMode) {
      setPaletteIndex(0);
      paletteInputRef.current?.focus();
    }
  }, [paletteMode]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest(".xterm")) return;
      if (event.key === "Escape") {
        actionsRef.current.closeTransient();
        return;
      }
      const modifier = event.ctrlKey || event.metaKey;
      if (!modifier) return;
      const key = event.key.toLowerCase();

      if (key === "s" && !event.shiftKey) {
        event.preventDefault();
        void actionsRef.current.save();
      } else if (key === "b" && !event.shiftKey) {
        event.preventDefault();
        actionsRef.current.toggleExplorer();
      } else if (key === "p" && event.shiftKey) {
        event.preventDefault();
        actionsRef.current.openPalette();
      } else if (key === "p" && !event.shiftKey) {
        event.preventDefault();
        actionsRef.current.openQuickOpen();
      } else if (key === "f" && !event.shiftKey) {
        event.preventDefault();
        actionsRef.current.openFind();
      } else if (key === "h" && !event.shiftKey) {
        event.preventDefault();
        actionsRef.current.openReplace();
      } else if (event.code === "Backquote") {
        event.preventDefault();
        actionsRef.current.toggleTerminal();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  React.useEffect(() => {
    if (!resizeMode) return;
    const handlePointerMove = (event: PointerEvent) => {
      if (resizeMode === "explorer") {
        const bounds = workspaceRef.current?.getBoundingClientRect();
        if (!bounds) return;
        setExplorerWidth(
          Math.max(180, Math.min(420, event.clientX - bounds.left)),
        );
      } else {
        setTerminalHeight(
          Math.max(120, Math.min(window.innerHeight - 170, window.innerHeight - event.clientY - 24)),
        );
      }
    };
    const stopResizing = () => setResizeMode(null);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResizing);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResizing);
    };
  }, [resizeMode]);

  const openFile = async (entry: FileEntry) => {
    setContextMenu(null);
    setSelectedPath(entry.path);
    setCurrentFolder(parentPath(entry.path));
    if (window.innerWidth < 768) setExplorerOpen(false);
    if (entry.type === "symlink") {
      setError("Symbolic links cannot be opened from the file explorer.");
      return;
    }
    const existing = openFiles.find((file) => file.path === entry.path);
    if (existing) {
      setActivePath(entry.path);
      setError(null);
      return;
    }

    setBusyOperation("open");
    setError(null);
    try {
      const response = await fetch(
        `/api/sandboxes/${encodeURIComponent(sandboxId)}/files/content?path=${encodePath(entry.path)}`,
        { cache: "no-store" },
      );
      if (!response.ok) throw new Error(await getApiError(response));
      const payload = (await response.json()) as ApiPayload<{
        content: string;
      }>;
      const content = payload.data?.content;
      if (typeof content !== "string") {
        throw new Error("The file service returned invalid content.");
      }
      setOpenFiles((current) => [
        ...current.filter((file) => file.path !== entry.path),
        { path: entry.path, content, savedContent: content },
      ]);
      setActivePath(entry.path);
      setNotice(null);
    } catch (readError) {
      setError(
        readError instanceof Error
          ? readError.message
          : "Could not open this file.",
      );
    } finally {
      setBusyOperation(null);
    }
  };

  const toggleFolder = async (entry: FileEntry) => {
    setContextMenu(null);
    setSelectedPath(entry.path);
    setCurrentFolder(entry.path);
    const isExpanded = expandedFolders.has(entry.path);
    setExpandedFolders((current) => {
      const next = new Set(current);
      if (isExpanded) next.delete(entry.path);
      else next.add(entry.path);
      return next;
    });
    if (!isExpanded && !entriesByFolder[entry.path]) {
      await refreshFolder(entry.path);
    }
  };

  const updateEditor = (content: string) => {
    if (!activePath) return;
    setOpenFiles((current) =>
      current.map((file) =>
        file.path === activePath ? { ...file, content } : file,
      ),
    );
    setNotice(null);
  };

  const saveFile = async () => {
    if (!editor || editor.content === editor.savedContent || !canEdit) return;
    const contentToSave = editor.content;
    const pathToSave = editor.path;
    setBusyOperation("save");
    setNotice("Saving changes");
    setError(null);
    try {
      const response = await fetch(
        `/api/sandboxes/${encodeURIComponent(sandboxId)}/files/content`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: pathToSave, content: contentToSave }),
        },
      );
      if (!response.ok) throw new Error(await getApiError(response));
      setOpenFiles((current) =>
        current.map((file) =>
          file.path === pathToSave
            ? { ...file, savedContent: contentToSave }
            : file,
        ),
      );
      setNotice("All changes saved");
      await refreshFolder(parentPath(pathToSave));
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Could not save file.",
      );
      setNotice("Save failed");
    } finally {
      setBusyOperation(null);
    }
  };

  const createEntry = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const kind = createKind;
    const trimmedName = newName.trim();
    if (!kind || !trimmedName || !canEdit) return;
    const path = currentFolder ? `${currentFolder}/${trimmedName}` : trimmedName;

    setBusyOperation("create");
    setError(null);
    try {
      const response = await fetch(
        `/api/sandboxes/${encodeURIComponent(sandboxId)}/files`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path, type: kind }),
        },
      );
      if (!response.ok) throw new Error(await getApiError(response));
      setCreateKind(null);
      setNewName("");
      setNotice(`${kind === "file" ? "File" : "Folder"} created`);
      await refreshFolder(currentFolder);
      if (kind === "file") {
        await openFile({
          path,
          name: trimmedName,
          type: "file",
          size: 0,
        });
      }
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Could not create this item.",
      );
    } finally {
      setBusyOperation(null);
    }
  };

  const renameEntry = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const sourcePath = renamePath;
    const trimmedName = renameName.trim();
    if (!sourcePath || !trimmedName || !canEdit) return;
    const folder = parentPath(sourcePath);
    const newPath = folder ? `${folder}/${trimmedName}` : trimmedName;
    if (newPath === sourcePath) {
      setRenamePath(null);
      return;
    }

    setBusyOperation("rename");
    setError(null);
    try {
      const response = await fetch(
        `/api/sandboxes/${encodeURIComponent(sandboxId)}/files`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: sourcePath, newPath }),
        },
      );
      if (!response.ok) throw new Error(await getApiError(response));

      setOpenFiles((current) =>
        current.map((file) =>
          isWithinPath(file.path, sourcePath)
            ? { ...file, path: replacePathPrefix(file.path, sourcePath, newPath) }
            : file,
        ),
      );
      if (activePath && isWithinPath(activePath, sourcePath)) {
        setActivePath(replacePathPrefix(activePath, sourcePath, newPath));
      }
      if (selectedPath && isWithinPath(selectedPath, sourcePath)) {
        setSelectedPath(replacePathPrefix(selectedPath, sourcePath, newPath));
      }
      setCurrentFolder((current) =>
        isWithinPath(current, sourcePath)
          ? replacePathPrefix(current, sourcePath, newPath)
          : current,
      );
      const nextExpanded = new Set(
        [...expandedFolders].map((path) =>
          isWithinPath(path, sourcePath)
            ? replacePathPrefix(path, sourcePath, newPath)
            : path,
        ),
      );
      setExpandedFolders(nextExpanded);
      setEntriesByFolder({});
      setRenamePath(null);
      setNotice("Item renamed");
      await Promise.all([...nextExpanded].map((path) => refreshFolder(path)));
    } catch (renameError) {
      setError(
        renameError instanceof Error
          ? renameError.message
          : "Could not rename this item.",
      );
    } finally {
      setBusyOperation(null);
    }
  };

  const uploadFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 10_000_000) {
      setError("Choose a file smaller than 10 MB.");
      return;
    }

    const query = new URLSearchParams({
      path: currentFolder,
      name: file.name,
    });
    setBusyOperation("upload");
    setError(null);
    try {
      const response = await fetch(
        `/api/sandboxes/${encodeURIComponent(sandboxId)}/files/upload?${query}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: file,
        },
      );
      if (!response.ok) throw new Error(await getApiError(response));
      setNotice(`${file.name} uploaded`);
      await refreshFolder(currentFolder);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Could not upload this file.",
      );
    } finally {
      setBusyOperation(null);
    }
  };

  const downloadFile = async (path: string) => {
    setContextMenu(null);
    setBusyOperation("download");
    setError(null);
    try {
      const response = await fetch(
        `/api/sandboxes/${encodeURIComponent(sandboxId)}/files/download?path=${encodePath(path)}`,
      );
      if (!response.ok) throw new Error(await getApiError(response));
      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = downloadUrl;
      anchor.download = baseName(path);
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1_000);
      setNotice("Download started");
    } catch (downloadError) {
      setError(
        downloadError instanceof Error
          ? downloadError.message
          : "Could not download this file.",
      );
    } finally {
      setBusyOperation(null);
    }
  };

  const performDelete = async () => {
    const path = confirmDeletePath;
    if (!path) return;
    setBusyOperation("delete");
    setError(null);
    try {
      const response = await fetch(
        `/api/sandboxes/${encodeURIComponent(sandboxId)}/files`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path }),
        },
      );
      if (!response.ok) throw new Error(await getApiError(response));
      const remainingFiles = openFiles.filter(
        (file) => !isWithinPath(file.path, path),
      );
      setOpenFiles(remainingFiles);
      if (activePath && isWithinPath(activePath, path)) {
        setActivePath(remainingFiles[0]?.path ?? null);
      }
      setEntriesByFolder((current) =>
        Object.fromEntries(
          Object.entries(current).filter(
            ([folder]) => !isWithinPath(folder, path),
          ),
        ),
      );
      setExpandedFolders(
        new Set(
          [...expandedFolders].filter((folder) => !isWithinPath(folder, path)),
        ),
      );
      const folder = parentPath(path);
      if (isWithinPath(currentFolder, path)) setCurrentFolder(folder);
      if (isWithinPath(selectedPath ?? "", path)) setSelectedPath(null);
      setConfirmDeletePath(null);
      setNotice("Item deleted");
      setContextMenu(null);
      await refreshFolder(folder);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Could not delete this item.",
      );
    } finally {
      setBusyOperation(null);
    }
  };

  const closeTab = (path: string) => {
    const file = openFiles.find((item) => item.path === path);
    if (
      file &&
      file.content !== file.savedContent &&
      !window.confirm(`Discard unsaved changes to ${baseName(path)}?`)
    ) {
      return;
    }
    const nextTabs = openFiles.filter((item) => item.path !== path);
    setOpenFiles(nextTabs);
    if (activePath === path) {
      const oldIndex = openFiles.findIndex((item) => item.path === path);
      setActivePath(nextTabs[Math.max(0, oldIndex - 1)]?.path ?? null);
    }
  };

  const refreshExplorer = async () => {
    const folders = new Set(["", ...expandedFolders]);
    await Promise.all([...folders].map((path) => refreshFolder(path)));
    setNotice("Explorer refreshed");
  };

  const beginCreate = (kind: CreateKind, folder = currentFolder) => {
    setContextMenu(null);
    setRenamePath(null);
    setCurrentFolder(folder);
    setCreateKind(kind);
    setNewName("");
    setError(null);
  };

  const beginRename = (path: string) => {
    setContextMenu(null);
    setCreateKind(null);
    setRenamePath(path);
    setRenameName(baseName(path));
    setError(null);
  };

  const openContextMenu = (
    event: React.MouseEvent,
    path: string,
    type: ContextMenuState["type"],
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedPath(path || null);
    if (path) setCurrentFolder(type === "directory" ? path : parentPath(path));
    setContextMenu({
      x: Math.min(event.clientX, window.innerWidth - 220),
      y: Math.min(event.clientY, window.innerHeight - 280),
      path,
      type,
    });
  };

  const knownEntries = Object.values(entriesByFolder).flat();
  const knownFiles = [
    ...new Map(
      knownEntries
        .filter((entry) => entry.type === "file")
        .map((entry) => [entry.path, entry]),
    ).values(),
  ].sort((left, right) => left.path.localeCompare(right.path));

  const commands: WorkspaceCommand[] = [
    {
      id: "save",
      label: "Save current file",
      shortcut: "Ctrl S",
      run: () => void saveFile(),
    },
    {
      id: "explorer",
      label: explorerOpen ? "Hide explorer" : "Show explorer",
      shortcut: "Ctrl B",
      run: () => setExplorerOpen((current) => !current),
    },
    {
      id: "terminal",
      label: terminalOpen ? "Hide terminal" : "Show terminal",
      shortcut: "Ctrl `",
      run: () => setTerminalOpen((current) => !current),
    },
    {
      id: "new-file",
      label: "Create file",
      run: () => beginCreate("file"),
    },
    {
      id: "new-folder",
      label: "Create folder",
      run: () => beginCreate("directory"),
    },
    {
      id: "refresh",
      label: "Refresh explorer",
      run: () => void refreshExplorer(),
    },
    ...(editor
      ? [
          {
            id: "close",
            label: "Close active editor tab",
            run: () => closeTab(editor.path),
          },
        ]
      : []),
  ].filter(
    (command) =>
      (command.id !== "save" || Boolean(editor && editor.content !== editor.savedContent)) &&
      (!["new-file", "new-folder"].includes(command.id) || canEdit),
  );

  const filteredCommands = commands.filter((command) =>
    command.label.toLowerCase().includes(paletteQuery.toLowerCase()),
  );
  const filteredFiles = knownFiles.filter((file) =>
    file.path.toLowerCase().includes(paletteQuery.toLowerCase()),
  );

  const actionsRef = React.useRef({
    save: saveFile,
    toggleExplorer: () => setExplorerOpen((current) => !current),
    toggleTerminal: () => setTerminalOpen((current) => !current),
    openPalette: () => {
      setPaletteMode("commands");
      setPaletteQuery("");
    },
    openQuickOpen: () => {
      setPaletteMode("files");
      setPaletteQuery("");
    },
    openFind: () => {
      setSearchOpen(true);
      setReplaceOpen(false);
    },
    openReplace: () => {
      setSearchOpen(true);
      setReplaceOpen(true);
    },
    closeTransient: () => {
      setContextMenu(null);
      setPaletteMode(null);
      setSearchOpen(false);
    },
  });
  actionsRef.current = {
    save: saveFile,
    toggleExplorer: () => setExplorerOpen((current) => !current),
    toggleTerminal: () => setTerminalOpen((current) => !current),
    openPalette: () => {
      setPaletteMode("commands");
      setPaletteQuery("");
    },
    openQuickOpen: () => {
      setPaletteMode("files");
      setPaletteQuery("");
    },
    openFind: () => {
      setSearchOpen(true);
      setReplaceOpen(false);
    },
    openReplace: () => {
      setSearchOpen(true);
      setReplaceOpen(true);
    },
    closeTransient: () => {
      setContextMenu(null);
      setPaletteMode(null);
      setSearchOpen(false);
    },
  };

  const editorExtensions = React.useMemo(
    () => [
      basicSetup,
      ...languageExtensions(editor?.path ?? ""),
      editorTheme,
      editorHighlight,
      keymap.of([
        { key: "Alt-ArrowUp", run: moveLineUp },
        { key: "Alt-ArrowDown", run: moveLineDown },
      ]),
    ],
    [editor?.path],
  );

  const updateCursorPosition = (update: ViewUpdate) => {
    if (!update.selectionSet && !update.docChanged) return;
    const position = update.state.selection.main.head;
    const line = update.state.doc.lineAt(position);
    setCursorPosition({
      line: line.number,
      column: position - line.from + 1,
    });
  };

  const findMatch = (direction: 1 | -1) => {
    const view = editorRef.current?.view;
    if (!view || !searchQuery) return;
    const current = view.state.selection.main.head;
    const doc = view.state.doc.toString();
    const found =
      direction === 1
        ? doc.indexOf(searchQuery, current + 1)
        : doc.lastIndexOf(searchQuery, Math.max(0, current - 1));
    const from = found < 0 ? (direction === 1 ? doc.indexOf(searchQuery) : doc.lastIndexOf(searchQuery)) : found;
    if (from < 0) return;
    view.dispatch({
      selection: { anchor: from, head: from + searchQuery.length },
      scrollIntoView: true,
    });
  };

  const replaceMatch = () => {
    const view = editorRef.current?.view;
    if (!view || !searchQuery) return;
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to);
    if (selected === searchQuery) {
      view.dispatch({
        changes: { from, to, insert: replaceQuery },
        selection: { anchor: from + replaceQuery.length },
      });
      return;
    }
    findMatch(1);
  };

  const replaceAll = () => {
    if (!editor || !searchQuery) return;
    updateEditor(editor.content.split(searchQuery).join(replaceQuery));
  };

  const onPaletteKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const count = paletteMode === "commands" ? filteredCommands.length : filteredFiles.length;
    if (event.key === "Escape") {
      event.preventDefault();
      setPaletteMode(null);
    } else if (event.key === "ArrowDown" && count > 0) {
      event.preventDefault();
      setPaletteIndex((current) => (current + 1) % count);
    } else if (event.key === "ArrowUp" && count > 0) {
      event.preventDefault();
      setPaletteIndex((current) => (current - 1 + count) % count);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (paletteMode === "commands") {
        filteredCommands[paletteIndex]?.run();
      } else {
        const file = filteredFiles[paletteIndex];
        if (file) void openFile(file);
      }
      setPaletteMode(null);
    }
  };

  const runCommand = (command: WorkspaceCommand) => {
    setPaletteMode(null);
    command.run();
  };

  const renderDirectory = (
    path: string,
    depth: number,
  ): React.ReactNode => {
    const entries = entriesByFolder[path] ?? [];
    return entries.map((entry) => {
      const isDirectory = entry.type === "directory";
      const expanded = expandedFolders.has(entry.path);
      const active = selectedPath === entry.path;
      const Icon = isDirectory
        ? expanded
          ? FolderOpen
          : Folder
        : fileIcon(entry.name);

      return (
        <React.Fragment key={entry.path}>
          <div
            className={`group/tree-row relative flex h-[26px] items-center pr-2 text-[12px] ${
              active
                ? "bg-white/[0.085] text-neutral-50"
                : "text-neutral-300 hover:bg-white/[0.045]"
            }`}
            style={{ paddingLeft: 8 + depth * 14 }}
            onContextMenu={(event) =>
              openContextMenu(event, entry.path, entry.type)
            }
          >
            <button
              type="button"
              onClick={() =>
                isDirectory ? void toggleFolder(entry) : void openFile(entry)
              }
              title={`${entry.path}${entry.type === "file" ? `, ${formatBytes(entry.size)}` : ""}`}
              className="flex h-full min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-orange-100"
            >
              {isDirectory ? (
                expanded ? (
                  <ChevronDown className="size-3 shrink-0 text-neutral-500" />
                ) : (
                  <ChevronRight className="size-3 shrink-0 text-neutral-500" />
                )
              ) : (
                <span className="size-3 shrink-0" />
              )}
              <Icon
                className={`size-3.5 shrink-0 ${fileIconColor(entry)}`}
                aria-hidden="true"
              />
              <span className="truncate">{entry.name}</span>
              {entry.type === "file" && (
                <span className="ml-auto hidden shrink-0 text-[10px] text-neutral-600 group-hover/tree-row:block">
                  {formatBytes(entry.size)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={(event) =>
                openContextMenu(event, entry.path, entry.type)
              }
              aria-label={`More actions for ${entry.name}`}
              title="More actions"
              className="ml-1 hidden size-5 shrink-0 items-center justify-center text-neutral-400 hover:text-white group-hover/tree-row:flex focus-visible:flex focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
            >
              <MoreHorizontal className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          {isDirectory && expanded && (
            <div>
              {loadingFolders.has(entry.path) && !entriesByFolder[entry.path] ? (
                <p
                  className="py-1 text-[11px] text-neutral-600"
                  style={{ paddingLeft: 26 + depth * 14 }}
                >
                  Loading…
                </p>
              ) : (
                renderDirectory(entry.path, depth + 1)
              )}
            </div>
          )}
        </React.Fragment>
      );
    });
  };

  const editorModified = Boolean(
    editor && editor.content !== editor.savedContent,
  );
  const isSaving = busyOperation === "save";
  const displayProjectName = projectName ?? "Projects";
  const resizeExplorer = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    setResizeMode("explorer");
  };
  const resizeTerminal = (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    setResizeMode("terminal");
  };
  const maxTerminalHeight =
    typeof window === "undefined"
      ? 600
      : Math.max(120, window.innerHeight - 170);
  const confirmLeave = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      hasUnsavedChanges &&
      !window.confirm("You have unsaved changes. Leave this workspace?")
    ) {
      event.preventDefault();
    }
  };

  return (
    <section
      ref={workspaceRef}
      aria-label="Sandbox cloud IDE"
      className="fixed inset-0 z-40 flex h-dvh w-screen flex-col overflow-hidden bg-[#0a0a0a] font-manrope text-neutral-100"
      onClick={() => {
        if (contextMenu) setContextMenu(null);
      }}
    >
      <header className="z-20 flex h-11 shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#0a0a0a] px-2 sm:px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setExplorerOpen((open) => !open)}
            aria-label={explorerOpen ? "Hide explorer" : "Show explorer"}
            title={`${explorerOpen ? "Hide" : "Show"} explorer (Ctrl+B)`}
            className={iconButtonClass}
          >
            {explorerOpen ? (
              <PanelLeftClose className="size-4" aria-hidden="true" />
            ) : (
              <PanelLeftOpen className="size-4" aria-hidden="true" />
            )}
          </button>
          <Link
            href="/dashboard"
            onClick={confirmLeave}
            aria-label="CodeDock dashboard"
            className="flex shrink-0 items-center gap-2 font-onest text-[13px] font-semibold tracking-tight text-neutral-100 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
          >
            <span className="grid size-6 place-items-center border border-white/20 font-mono text-[9px] text-orange-100">
              CD
            </span>
            <span className="hidden sm:inline">CodeDock</span>
          </Link>
          <span className="text-neutral-700">/</span>
          <Link
            href={projectHref}
            onClick={confirmLeave}
            className="max-w-[13ch] truncate text-xs text-neutral-500 hover:text-neutral-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100 sm:max-w-[22ch]"
            title={displayProjectName}
          >
            {displayProjectName}
          </Link>
          <span className="text-neutral-700">/</span>
          <span className="max-w-[15ch] truncate text-xs font-medium text-neutral-200 sm:max-w-[30ch]">
            {sandboxName}
          </span>
          <span className="hidden h-4 w-px bg-white/10 md:block" />
          <span
            className={`hidden items-center gap-1.5 text-[11px] md:inline-flex ${
              canEdit ? "text-emerald-300" : sandbox.status === "FAILED" ? "text-red-300" : "text-neutral-400"
            }`}
            aria-live="polite"
          >
            <span
              className={`size-1.5 rounded-full border ${
                canEdit ? "border-emerald-300" : sandbox.status === "FAILED" ? "border-red-300" : "border-neutral-500"
              }`}
              aria-hidden="true"
            />
            {sandbox.status.toLowerCase()}
          </span>
          <span className="hidden font-mono text-[11px] text-neutral-600 lg:inline">
            /workspace
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setPaletteMode("files");
              setPaletteQuery("");
            }}
            aria-label="Quick open file"
            title="Quick open (Ctrl+P)"
            className={`${iconButtonClass} hidden sm:inline-flex`}
          >
            <Search className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPaletteMode("commands");
              setPaletteQuery("");
            }}
            aria-label="Open command palette"
            title="Command palette (Ctrl+Shift+P)"
            className={`${iconButtonClass} hidden sm:inline-flex`}
          >
            <Command className="size-3.5" aria-hidden="true" />
          </button>
          <SandboxActions
            sandbox={sandbox}
            variant="toolbar"
            redirectTo={projectHref}
            hasUnsavedChanges={hasUnsavedChanges}
          />
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {explorerOpen && (
          <button
            type="button"
            onClick={() => setExplorerOpen(false)}
            aria-label="Close explorer"
            className="absolute inset-0 z-10 bg-black/50 md:hidden"
          />
        )}
        <aside
          aria-label="File explorer"
          className={`${
            explorerOpen ? "flex" : "hidden"
          } absolute inset-y-0 left-0 z-20 flex-col border-r border-white/10 bg-[#0e0e0e] md:static md:z-auto`}
          style={{ width: explorerWidth }}
        >
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.06] px-3">
            <h2 className="text-[10px] font-semibold tracking-[0.12em] text-neutral-400">
              EXPLORER
            </h2>
            <div className="flex items-center gap-0.5">
              <ExplorerTool
                label="New file"
                icon={FilePlus2}
                onClick={() => beginCreate("file")}
                disabled={!canEdit || Boolean(busyOperation)}
              />
              <ExplorerTool
                label="New folder"
                icon={FolderPlus}
                onClick={() => beginCreate("directory")}
                disabled={!canEdit || Boolean(busyOperation)}
              />
              <ExplorerTool
                label="Upload file"
                icon={Upload}
                onClick={() => uploadInput.current?.click()}
                disabled={!canEdit || Boolean(busyOperation)}
              />
              <ExplorerTool
                label="Refresh explorer"
                icon={RefreshCw}
                onClick={() => void refreshExplorer()}
                disabled={!canEdit || Boolean(busyOperation)}
              />
              <input
                ref={uploadInput}
                type="file"
                className="hidden"
                onChange={(event) => void uploadFile(event)}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setCurrentFolder("");
              setExpandedFolders((current) => new Set(current).add(""));
            }}
            onContextMenu={(event) => openContextMenu(event, "", "root")}
            className="flex h-8 shrink-0 items-center gap-2 border-b border-white/[0.06] px-3 text-left text-[11px] font-medium text-neutral-200 hover:bg-white/[0.035] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-orange-100"
          >
            <ChevronDown className="size-3 text-neutral-500" aria-hidden="true" />
            <HardDrive className="size-3.5 text-neutral-400" aria-hidden="true" />
            <span className="truncate">{sandboxName}</span>
            <span className="ml-auto font-mono text-[10px] text-neutral-600">
              /workspace
            </span>
          </button>

          <div className="min-h-0 flex-1 overflow-y-auto py-1">
            {loadingFolders.has("") && !entriesByFolder[""] ? (
              <p className="px-4 py-3 text-[11px] text-neutral-500">
                Reading workspace…
              </p>
            ) : null}
            {renderDirectory("", 0)}
            {!loadingFolders.has("") &&
              entriesByFolder[""]?.length === 0 &&
              canEdit && (
                <div className="px-4 py-4 text-[11px] leading-5 text-neutral-500">
                  No files yet.
                  <button
                    type="button"
                    onClick={() => beginCreate("file", "")}
                    className="mt-1 block text-left text-neutral-300 hover:text-white focus-visible:outline-none focus-visible:underline"
                  >
                    Create a file
                  </button>
                </div>
              )}
            {!canEdit && (
              <p className="px-4 py-3 text-[11px] leading-5 text-neutral-500">
                Start this sandbox to browse and manage its files.
              </p>
            )}
          </div>

          {(createKind || renamePath) && (
            <form
              onSubmit={createKind ? createEntry : renameEntry}
              className="shrink-0 border-t border-white/10 bg-[#111111] p-2"
            >
              <label
                htmlFor="sandbox-entry-name"
                className="mb-1.5 block text-[10px] text-neutral-400"
              >
                {createKind
                  ? `New ${createKind === "file" ? "file" : "folder"} in /workspace${currentFolder ? `/${currentFolder}` : ""}`
                  : `Rename ${baseName(renamePath ?? "")}`}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  ref={(node) => {
                    if (node) requestAnimationFrame(() => node.focus());
                  }}
                  id="sandbox-entry-name"
                  value={createKind ? newName : renameName}
                  onChange={(event) =>
                    createKind
                      ? setNewName(event.target.value)
                      : setRenameName(event.target.value)
                  }
                  maxLength={255}
                  autoComplete="off"
                  placeholder={createKind === "directory" ? "src" : "index.ts"}
                  className="h-7 min-w-0 flex-1 border border-white/15 bg-[#090909] px-2 font-mono text-[11px] text-neutral-100 outline-none focus:border-orange-100/70"
                />
                <button
                  type="submit"
                  disabled={
                    !(createKind ? newName.trim() : renameName.trim()) ||
                    Boolean(busyOperation)
                  }
                  aria-label={createKind ? "Create item" : "Save new name"}
                  className="flex size-7 shrink-0 items-center justify-center bg-neutral-100 text-neutral-900 hover:bg-neutral-200 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
                >
                  <Check className="size-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateKind(null);
                    setRenamePath(null);
                  }}
                  aria-label="Cancel"
                  className={iconButtonClass}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </form>
          )}
        </aside>

        {explorerOpen && (
          <div
            role="separator"
            aria-label="Resize file explorer"
            aria-orientation="vertical"
            aria-valuemin={180}
            aria-valuemax={420}
            aria-valuenow={explorerWidth}
            tabIndex={0}
            onPointerDown={resizeExplorer}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                setExplorerWidth((width) => Math.max(180, width - 16));
              }
              if (event.key === "ArrowRight") {
                event.preventDefault();
                setExplorerWidth((width) => Math.min(420, width + 16));
              }
            }}
            className="group hidden w-1 shrink-0 cursor-col-resize touch-none justify-center hover:bg-white/20 focus-visible:bg-white/20 md:flex"
          >
            <span className="w-px bg-white/[0.03] group-hover:bg-transparent" />
          </div>
        )}

        <div
          className={`flex min-h-0 min-w-0 flex-1 flex-col ${
            terminalMaximized ? "hidden" : ""
          }`}
        >
          {error && (
            <div
              role="alert"
              className="flex min-h-8 shrink-0 items-center gap-2 border-b border-red-300/20 px-3 py-1 text-[11px] text-red-200"
            >
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
              <p className="min-w-0 flex-1 truncate">{error}</p>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className={iconButtonClass}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-white/10 bg-[#101010]">
            {openFiles.map((file) => {
              const isActive = file.path === activePath;
              const isModified = file.content !== file.savedContent;
              return (
                <div
                  key={file.path}
                  className={`flex min-w-[125px] max-w-[220px] items-center border-r border-white/[0.07] ${
                    isActive
                      ? "border-t border-t-orange-100 bg-[#0a0a0a] text-neutral-100"
                      : "border-t border-t-transparent text-neutral-400"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActivePath(file.path)}
                    className="flex h-full min-w-0 flex-1 items-center gap-2 px-3 text-left text-[11px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-orange-100"
                    title={file.path}
                  >
                    <FileCode2 className="size-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
                    <span className="truncate">{baseName(file.path)}</span>
                    {isModified ? (
                      <span
                        aria-label="Unsaved changes"
                        className="size-1.5 shrink-0 rounded-full bg-neutral-300"
                      />
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => closeTab(file.path)}
                    aria-label={`Close ${baseName(file.path)}`}
                    className="mr-1 flex size-5 shrink-0 items-center justify-center text-neutral-500 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            {openFiles.length === 0 && (
              <span className="flex items-center px-3 text-[11px] text-neutral-600">
                No file open
              </span>
            )}
          </div>

          {editor && (
            <div className="flex h-7 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#0d0d0d] px-3 text-[10px]">
              <div className="flex min-w-0 items-center gap-1.5 overflow-hidden text-neutral-500">
                <span className="shrink-0 text-neutral-400">workspace</span>
                {editor.path.split("/").map((part, index, parts) => (
                  <React.Fragment key={`${part}-${index}`}>
                    <ChevronRight className="size-2.5 shrink-0 text-neutral-700" aria-hidden="true" />
                    <span
                      className={`truncate ${index === parts.length - 1 ? "text-neutral-300" : ""}`}
                    >
                      {part}
                    </span>
                  </React.Fragment>
                ))}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="hidden text-neutral-500 sm:inline">
                  {isSaving ? "Saving…" : editorModified ? "Unsaved" : notice ?? "Saved"}
                </span>
                <button
                  type="button"
                  onClick={() => void saveFile()}
                  disabled={!canEdit || !editorModified || Boolean(busyOperation)}
                  title="Save file (Ctrl+S)"
                  className="h-6 px-2 text-[10px] text-neutral-300 hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
                >
                  Save
                </button>
              </div>
            </div>
          )}

          {searchOpen && editor && (
            <div className="z-10 flex shrink-0 items-center justify-end gap-1.5 border-b border-white/10 bg-[#111111] px-2 py-1.5">
              <Search className="size-3.5 text-neutral-500" aria-hidden="true" />
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") findMatch(event.shiftKey ? -1 : 1);
                  if (event.key === "Escape") setSearchOpen(false);
                }}
                aria-label="Find in file"
                placeholder="Find"
                className="h-7 w-36 border border-white/10 bg-[#090909] px-2 text-[11px] outline-none focus:border-orange-100/60"
              />
              {replaceOpen && (
                <>
                  <input
                    value={replaceQuery}
                    onChange={(event) => setReplaceQuery(event.target.value)}
                    aria-label="Replace with"
                    placeholder="Replace"
                    className="h-7 w-36 border border-white/10 bg-[#090909] px-2 text-[11px] outline-none focus:border-orange-100/60"
                  />
                  <button
                    type="button"
                    onClick={replaceMatch}
                    className="h-7 px-2 text-[10px] text-neutral-300 hover:bg-white/5"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={replaceAll}
                    className="h-7 px-2 text-[10px] text-neutral-300 hover:bg-white/5"
                  >
                    All
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setReplaceOpen((open) => !open)}
                aria-label={replaceOpen ? "Hide replace" : "Show replace"}
                title={replaceOpen ? "Hide replace" : "Show replace"}
                className={iconButtonClass}
              >
                <Pencil className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className={iconButtonClass}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-[#0b0b0b]">
            {editor ? (
              <div
                className="h-full min-h-0 overflow-hidden"
              >
                <CodeMirror
                  key={editor.path}
                  ref={editorRef}
                  value={editor.content}
                  height="100%"
                  theme="none"
                  basicSetup={false}
                  extensions={editorExtensions}
                  onChange={updateEditor}
                  onUpdate={updateCursorPosition}
                  autoFocus
                  aria-label={`Edit ${editor.path}`}
                />
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                {busyOperation === "open" ? (
                  <p className="text-xs text-neutral-500">Opening file…</p>
                ) : (
                  <>
                    <Code2
                      className="mb-3 size-8 text-neutral-700"
                      strokeWidth={1.4}
                      aria-hidden="true"
                    />
                    <h2 className="text-xs font-medium text-neutral-300">
                      {canEdit ? "Choose a file to start editing" : "Sandbox is not running"}
                    </h2>
                    <p className="mt-1.5 max-w-sm text-[11px] leading-5 text-neutral-500">
                      {canEdit
                        ? "Open a file from the explorer or create one in /workspace."
                        : sandbox.status === "FAILED"
                          ? sandbox.errorMessage ?? "The sandbox could not be started."
                          : "Start this sandbox to browse files and open its terminal."}
                    </p>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => beginCreate("file", currentFolder)}
                        className="mt-4 inline-flex h-7 items-center gap-2 border border-white/15 px-2.5 text-[11px] text-neutral-300 hover:border-white/30 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
                      >
                        <FilePlus2 className="size-3.5" aria-hidden="true" />
                        New file
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {terminalOpen && !terminalMaximized ? (
            <>
              <div
                role="separator"
                aria-label="Resize terminal panel"
                aria-orientation="horizontal"
                aria-valuemin={120}
                aria-valuemax={maxTerminalHeight}
                aria-valuenow={terminalHeight}
                tabIndex={0}
                onPointerDown={resizeTerminal}
                onKeyDown={(event) => {
                  if (event.key === "ArrowUp") {
                    event.preventDefault();
                    setTerminalHeight((height) =>
                      Math.min(maxTerminalHeight, height + 16),
                    );
                  }
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    setTerminalHeight((height) => Math.max(120, height - 16));
                  }
                }}
                className="group flex h-1 shrink-0 cursor-row-resize touch-none items-center justify-center hover:bg-white/20 focus-visible:bg-white/20"
              >
                <span className="h-px w-full bg-white/[0.05] group-hover:bg-transparent" />
              </div>
            </>
          ) : null}
          <div
            className={`min-h-0 shrink-0 overflow-hidden ${
              terminalOpen ? "" : "hidden"
            } ${terminalMaximized ? "flex-1" : ""}`}
            style={
              terminalOpen && !terminalMaximized
                ? { height: terminalHeight }
                : undefined
            }
          >
            <SandboxTerminal
              sandboxId={sandboxId}
              status={sandbox.status}
              errorMessage={sandbox.errorMessage}
              maximized={terminalMaximized}
              onConnectionChange={setTerminalConnection}
              onToggleMaximize={() =>
                setTerminalMaximized((maximized) => !maximized)
              }
            />
          </div>
        </div>
      </div>

      <footer className="z-20 flex h-[23px] shrink-0 items-center justify-between gap-2 border-t border-white/10 bg-[#111111] px-2 font-mono text-[10px] text-neutral-400 sm:px-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="inline-flex shrink-0 items-center gap-1.5">
            <span
              className={`size-1.5 rounded-full border ${
                canEdit ? "border-emerald-300" : "border-neutral-500"
              }`}
              aria-hidden="true"
            />
            <span>{canEdit ? "Connected" : sandbox.status.toLowerCase()}</span>
          </span>
          <span className="hidden truncate text-neutral-500 sm:inline">
            /workspace{editor?.path ? `/${parentPath(editor.path)}` : ""}
          </span>
          <span className="hidden sm:inline">UTF-8</span>
          <span className="hidden sm:inline">LF</span>
          {editor ? (
            <span>
              Ln {cursorPosition.line}, Col {cursorPosition.column}
            </span>
          ) : null}
          {notice && !editorModified && (
            <span className="hidden text-neutral-500 md:inline">{notice}</span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <span
              className={`size-1.5 rounded-full border ${
                terminalConnection === "connected"
                  ? "border-emerald-300"
                  : terminalConnection === "error"
                    ? "border-red-300"
                    : "border-neutral-500"
              }`}
              aria-hidden="true"
            />
            {terminalConnection === "connected"
              ? "Terminal"
              : terminalConnection === "unavailable"
                ? "Terminal off"
                : terminalConnection}
          </span>
          <button
            type="button"
            onClick={() => {
              setTerminalOpen((open) => !open);
              setTerminalMaximized(false);
            }}
            title={`${terminalOpen ? "Hide" : "Show"} terminal (Ctrl+\`)`}
            aria-label={terminalOpen ? "Hide terminal" : "Show terminal"}
            className="inline-flex items-center gap-1.5 text-neutral-400 hover:text-neutral-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-orange-100"
          >
            <TerminalSquare className="size-3" aria-hidden="true" />
            <span className="hidden sm:inline">Terminal</span>
          </button>
        </div>
      </footer>

      {resizeMode && (
        <div className={`pointer-events-none fixed inset-0 z-[60] ${resizeMode === "explorer" ? "cursor-col-resize" : "cursor-row-resize"}`} />
      )}

      {contextMenu &&
        createPortal(
          <ContextMenu
            menu={contextMenu}
            onClose={() => setContextMenu(null)}
            onOpen={() => {
              const entry = knownEntries.find(
                (item) => item.path === contextMenu.path,
              );
              if (entry) void openFile(entry);
            }}
            onCreate={(kind) =>
              beginCreate(
                kind,
                contextMenu.type === "directory"
                  ? contextMenu.path
                  : parentPath(contextMenu.path),
              )
            }
            onRename={() => beginRename(contextMenu.path)}
            onDownload={() => void downloadFile(contextMenu.path)}
            onDelete={() => {
              setConfirmDeletePath(contextMenu.path);
              setContextMenu(null);
            }}
            canEdit={canEdit}
          />,
          document.body,
        )}

      {paletteMode &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 px-3 pt-[12vh] backdrop-blur-[2px]"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) setPaletteMode(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={
                paletteMode === "commands" ? "Command palette" : "Quick open file"
              }
              className="w-full max-w-[560px] overflow-hidden border border-white/15 bg-[#111111]"
            >
              <div className="flex h-11 items-center gap-2 border-b border-white/10 px-3">
                {paletteMode === "commands" ? (
                  <Command className="size-4 text-orange-100" aria-hidden="true" />
                ) : (
                  <Search className="size-4 text-orange-100" aria-hidden="true" />
                )}
                <input
                  ref={paletteInputRef}
                  value={paletteQuery}
                  onChange={(event) => {
                    setPaletteQuery(event.target.value);
                    setPaletteIndex(0);
                  }}
                  onKeyDown={onPaletteKeyDown}
                  aria-label={
                    paletteMode === "commands"
                      ? "Search commands"
                      : "Search workspace files"
                  }
                  placeholder={
                    paletteMode === "commands"
                      ? "Type a command"
                      : "Search files by name or path"
                  }
                  className="h-full min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-neutral-600"
                />
                <kbd className="hidden border border-white/10 px-1.5 py-0.5 font-mono text-[9px] text-neutral-500 sm:inline">
                  ESC
                </kbd>
              </div>
              <div className="max-h-[min(55vh,420px)] overflow-y-auto py-1">
                {paletteMode === "commands" ? (
                  filteredCommands.length ? (
                    filteredCommands.map((command, index) => (
                      <button
                        key={command.id}
                        type="button"
                        onMouseEnter={() => setPaletteIndex(index)}
                        onClick={() => runCommand(command)}
                        className={`flex h-9 w-full items-center justify-between px-3 text-left text-xs ${
                          index === paletteIndex
                            ? "bg-white/[0.08] text-white"
                            : "text-neutral-300 hover:bg-white/[0.04]"
                        }`}
                      >
                        <span>{command.label}</span>
                        {command.shortcut && (
                          <kbd className="font-mono text-[10px] text-neutral-600">
                            {command.shortcut}
                          </kbd>
                        )}
                      </button>
                    ))
                  ) : (
                    <p className="px-3 py-4 text-xs text-neutral-500">
                      No matching commands.
                    </p>
                  )
                ) : filteredFiles.length ? (
                  filteredFiles.map((file, index) => (
                    <button
                      key={file.path}
                      type="button"
                      onMouseEnter={() => setPaletteIndex(index)}
                      onClick={() => {
                        setPaletteMode(null);
                        void openFile(file);
                      }}
                      className={`flex h-9 w-full items-center gap-2 px-3 text-left text-xs ${
                        index === paletteIndex
                          ? "bg-white/[0.08] text-white"
                          : "text-neutral-300 hover:bg-white/[0.04]"
                      }`}
                    >
                      <FileCode2 className="size-3.5 shrink-0 text-neutral-500" aria-hidden="true" />
                      <span className="truncate">{baseName(file.path)}</span>
                      <span className="ml-auto truncate font-mono text-[10px] text-neutral-600">
                        {file.path}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-4 text-xs text-neutral-500">
                    No matching files in the loaded folders.
                  </p>
                )}
              </div>
              <footer className="border-t border-white/[0.07] px-3 py-2 text-[10px] text-neutral-600">
                {paletteMode === "commands"
                  ? "Commands for this workspace"
                  : "Open files from folders already browsed in the explorer"}
              </footer>
            </div>
          </div>,
          document.body,
        )}

      <ConfirmDialog
        open={Boolean(confirmDeletePath)}
        title={`Delete "${baseName(confirmDeletePath ?? "")}"?`}
        confirmLabel="Delete item"
        busyLabel="Deleting"
        busy={busyOperation === "delete"}
        error={error}
        onConfirm={() => void performDelete()}
        onCancel={() => setConfirmDeletePath(null)}
      >
        {selectedEntry?.type === "directory"
          ? "This folder and everything inside it will be permanently deleted."
          : "This file will be permanently deleted."}
        {openFiles.some(
          (file) =>
            isWithinPath(file.path, confirmDeletePath ?? "") &&
            file.content !== file.savedContent,
        ) && " Unsaved editor changes inside it will also be lost."}
      </ConfirmDialog>
    </section>
  );
}

function ExplorerTool({
  label,
  icon: Icon,
  onClick,
  disabled,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={iconButtonClass}
    >
      <Icon className="size-3.5" aria-hidden="true" />
    </button>
  );
}

function ContextMenu({
  menu,
  onClose,
  onOpen,
  onCreate,
  onRename,
  onDownload,
  onDelete,
  canEdit,
}: {
  menu: ContextMenuState;
  onClose: () => void;
  onOpen: () => void;
  onCreate: (kind: CreateKind) => void;
  onRename: () => void;
  onDownload: () => void;
  onDelete: () => void;
  canEdit: boolean;
}) {
  const isRoot = menu.type === "root";
  const isFile = menu.type === "file";
  const isSymlink = menu.type === "symlink";
  return (
    <div
      role="menu"
      aria-label="File actions"
      className="fixed z-[80] min-w-[190px] border border-white/15 bg-[#151515] py-1"
      style={{ left: menu.x, top: menu.y }}
      onClick={(event) => event.stopPropagation()}
    >
      {isFile && (
        <ContextMenuItem label="Open" onClick={onOpen} icon={FileCode2} />
      )}
      <ContextMenuItem
        label="New file"
        onClick={() => onCreate("file")}
        icon={FilePlus2}
        disabled={!canEdit}
      />
      <ContextMenuItem
        label="New folder"
        onClick={() => onCreate("directory")}
        icon={FolderPlus}
        disabled={!canEdit}
      />
      {!isRoot && (
        <>
          <div className="my-1 border-t border-white/[0.08]" />
          <ContextMenuItem
            label="Rename"
            onClick={onRename}
            icon={Pencil}
            disabled={!canEdit || isSymlink}
          />
          {isFile && (
            <ContextMenuItem
              label="Download"
              onClick={onDownload}
              icon={Download}
              disabled={!canEdit}
            />
          )}
          <ContextMenuItem
            label="Delete"
            onClick={onDelete}
            icon={Trash2}
            danger
            disabled={!canEdit || isSymlink}
          />
        </>
      )}
      <div className="my-1 border-t border-white/[0.08]" />
      <ContextMenuItem label="Close menu" onClick={onClose} icon={X} />
    </div>
  );
}

function ContextMenuItem({
  label,
  onClick,
  icon: Icon,
  disabled = false,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  icon: LucideIcon;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className={`flex h-8 w-full items-center gap-2 px-3 text-left text-[11px] disabled:cursor-not-allowed disabled:opacity-40 ${
        danger
          ? "text-red-300 hover:bg-red-400/10"
          : "text-neutral-300 hover:bg-white/[0.07] hover:text-white"
      }`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </button>
  );
}

function fileIcon(name: string) {
  const extension = name.split(".").pop()?.toLowerCase();
  return [
    "ts",
    "tsx",
    "js",
    "jsx",
    "json",
    "css",
    "html",
    "py",
    "go",
    "rs",
    "md",
  ].includes(extension ?? "")
    ? FileCode2
    : File;
}

function fileIconColor(entry: Pick<FileEntry, "name" | "type">) {
  if (entry.type === "directory") return "text-neutral-400";
  if (entry.type === "symlink") return "text-neutral-500";
  return "text-neutral-400";
}
