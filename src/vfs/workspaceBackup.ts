import type { CompilerStandard, Language } from '../types/compiler';
import type { VirtualFile, VirtualFolder } from './types';
import {
  bytesEqual,
  createVirtualFile,
  createVirtualFolder,
  encodeUtf8,
  getParentFolderPaths,
  hasBinaryBytes,
  isBinaryFileName,
  normalizePath,
} from './vfsHelpers';

export const WORKSPACE_BACKUP_FORMAT = 'offline-cpp-studio-backup';
export const WORKSPACE_BACKUP_VERSION = 1;

const VALID_CPP_STANDARDS = new Set<CompilerStandard>(['c++14', 'c++17', 'c++20', 'c++23']);
const VALID_C_STANDARDS = new Set<CompilerStandard>(['c99', 'c11', 'c17']);

export interface BackupFileEntry {
  path: string;
  encoding: 'utf8' | 'base64';
  data: string;
  isBinary: boolean;
  updatedAt: number;
}

export interface WorkspaceBackupSnapshot {
  format: typeof WORKSPACE_BACKUP_FORMAT;
  version: typeof WORKSPACE_BACKUP_VERSION;
  exportedAt: string;
  language: Language;
  standards: Record<Language, CompilerStandard>;
  entryFile: string;
  activeFile: string;
  folders: string[];
  files: BackupFileEntry[];
}

export interface RestoredWorkspaceData {
  exportedAt: string;
  language: Language;
  standards: Record<Language, CompilerStandard>;
  entryFile: string;
  activeFile: string;
  files: VirtualFile[];
  folders: VirtualFolder[];
}

export type ParseWorkspaceBackupResult =
  | { ok: true; data: RestoredWorkspaceData }
  | { ok: false; error: string };

/**
 * Stack-safe Base64 encoder for arbitrary Uint8Array payloads (including 0x00 and 0x80..0xFF).
 * Works identically in iPadOS Safari PWA and Node.js with zero dependencies.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  if (bytes.byteLength === 0) return '';
  if (typeof btoa === 'function') {
    const CHUNK_SIZE = 0x8000;
    const chunks: string[] = [];
    for (let i = 0; i < bytes.byteLength; i += CHUNK_SIZE) {
      const end = Math.min(i + CHUNK_SIZE, bytes.byteLength);
      let chunk = '';
      for (let j = i; j < end; j += 1) {
        chunk += String.fromCharCode(bytes[j]);
      }
      chunks.push(chunk);
    }
    return btoa(chunks.join(''));
  }
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
}

/**
 * Strict Base64 decoder returning raw Uint8Array bytes.
 * Throws if input contains invalid Base64 characters.
 */
export function base64ToBytes(encoded: string): Uint8Array {
  const cleaned = encoded.replace(/\s+/g, '');
  if (cleaned.length === 0) return new Uint8Array(0);
  if (cleaned.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new Error('Некорректные данные Base64 в резервной копии.');
  }
  if (typeof atob === 'function') {
    const binary = atob(cleaned);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i) & 0xff;
    }
    return out;
  }
  const buf = Buffer.from(cleaned, 'base64');
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength).slice();
}

export function getWorkspaceBackupFilename(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `cpp-studio-backup-${year}-${month}-${day}.json`;
}

export function createWorkspaceBackupSnapshot(params: {
  filesMap: Record<string, VirtualFile>;
  foldersMap: Record<string, VirtualFolder>;
  language: Language;
  standards: Record<Language, CompilerStandard>;
  entryFile: string;
  activeFile: string;
  exportedAt?: string;
}): WorkspaceBackupSnapshot {
  const files: BackupFileEntry[] = [];
  const folderSet = new Set<string>();

  for (const folder of Object.values(params.foldersMap)) {
    const norm = normalizePath(folder.path);
    if (norm) {
      folderSet.add(norm);
      for (const parent of getParentFolderPaths(norm)) {
        folderSet.add(parent);
      }
    }
  }

  const sortedFileNames = Object.keys(params.filesMap).sort((a, b) => a.localeCompare(b));
  for (const rawName of sortedFileNames) {
    const file = params.filesMap[rawName];
    if (!file) continue;
    const normPath = normalizePath(file.name);
    if (!normPath) continue;

    for (const parent of getParentFolderPaths(normPath)) {
      folderSet.add(parent);
    }

    const isBin = Boolean(file.isBinary) || isBinaryFileName(normPath) || hasBinaryBytes(file.bytes);
    // Guarantee byte-exact roundtrip: only use utf8 encoding if re-encoding file.content matches file.bytes identically
    const canUseUtf8 = !isBin && bytesEqual(encodeUtf8(file.content), file.bytes);

    files.push({
      path: normPath,
      encoding: canUseUtf8 ? 'utf8' : 'base64',
      data: canUseUtf8 ? file.content : bytesToBase64(file.bytes),
      isBinary: isBin,
      updatedAt: Number.isFinite(file.updatedAt) ? file.updatedAt : Date.now(),
    });
  }

  const normEntry = normalizePath(params.entryFile) || (params.language === 'c' ? 'main.c' : 'main.cpp');
  const normActive = normalizePath(params.activeFile) || normEntry;

  return {
    format: WORKSPACE_BACKUP_FORMAT,
    version: WORKSPACE_BACKUP_VERSION,
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    language: params.language === 'c' ? 'c' : 'cpp',
    standards: {
      cpp: VALID_CPP_STANDARDS.has(params.standards.cpp) ? params.standards.cpp : 'c++20',
      c: VALID_C_STANDARDS.has(params.standards.c) ? params.standards.c : 'c17',
    },
    entryFile: normEntry,
    activeFile: normActive,
    folders: Array.from(folderSet).sort((a, b) => a.localeCompare(b)),
    files,
  };
}

export function serializeWorkspaceBackup(snapshot: WorkspaceBackupSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

function isSafeBackupPath(rawPath: string): string | null {
  if (typeof rawPath !== 'string' || !rawPath.trim()) return null;
  if (rawPath.includes('\0') || rawPath.includes('..')) return null;
  const norm = normalizePath(rawPath);
  if (!norm) return null;
  const segments = norm.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..' || /[<>:"|?*]/.test(seg))) {
    return null;
  }
  return norm;
}

export function parseWorkspaceBackupJson(rawText: string): ParseWorkspaceBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Файл не является корректным JSON.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Неверная структура файла резервной копии.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== WORKSPACE_BACKUP_FORMAT) {
    return {
      ok: false,
      error: 'Этот JSON-файл не является резервной копией C++ Studio.',
    };
  }

  if (obj.version !== WORKSPACE_BACKUP_VERSION) {
    return {
      ok: false,
      error: `Неподдерживаемая версия резервной копии: ${String(obj.version)}.`,
    };
  }

  if (!Array.isArray(obj.files) || obj.files.length === 0) {
    return {
      ok: false,
      error: 'Резервная копия не содержит файлов.',
    };
  }

  const now = Date.now();
  const seenFiles = new Set<string>();
  const files: VirtualFile[] = [];
  const folderSet = new Set<string>();

  if (obj.folders !== undefined) {
    if (!Array.isArray(obj.folders)) {
      return {
        ok: false,
        error: 'Поле папок (folders) в резервной копии повреждено.',
      };
    }
    for (const rawFolder of obj.folders) {
      if (typeof rawFolder !== 'string') {
        return { ok: false, error: 'Обнаружено некорректное имя папки в резервной копии.' };
      }
      const normFolder = isSafeBackupPath(rawFolder);
      if (!normFolder) {
        return { ok: false, error: `Недопустимый путь папки: «${rawFolder}».` };
      }
      folderSet.add(normFolder);
      for (const parent of getParentFolderPaths(normFolder)) {
        folderSet.add(parent);
      }
    }
  }

  for (let i = 0; i < obj.files.length; i += 1) {
    const rawItem = obj.files[i];
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return { ok: false, error: `Повреждена запись файла #${i + 1}.` };
    }
    const item = rawItem as Record<string, unknown>;
    const normPath = isSafeBackupPath(String(item.path ?? ''));
    if (!normPath) {
      return { ok: false, error: `Недопустимый путь файла в записи #${i + 1}.` };
    }
    if (seenFiles.has(normPath)) {
      return { ok: false, error: `Дублирующийся файл в резервной копии: «${normPath}».` };
    }
    if (item.encoding !== 'utf8' && item.encoding !== 'base64') {
      return {
        ok: false,
        error: `Неизвестная кодировка файла «${normPath}»: ${String(item.encoding)}.`,
      };
    }
    if (typeof item.data !== 'string') {
      return { ok: false, error: `Отсутствует содержимое файла «${normPath}».` };
    }

    const updatedAt =
      typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
        ? item.updatedAt
        : now;

    let vf: VirtualFile;
    if (item.encoding === 'base64') {
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(item.data);
      } catch (err) {
        return {
          ok: false,
          error: `Повреждены бинарные данные файла «${normPath}»: ${
            err instanceof Error ? err.message : String(err)
          }`,
        };
      }
      vf = createVirtualFile(normPath, bytes, updatedAt);
    } else {
      vf = createVirtualFile(normPath, item.data, updatedAt);
    }

    seenFiles.add(normPath);
    files.push(vf);
    for (const parent of getParentFolderPaths(normPath)) {
      folderSet.add(parent);
    }
  }

  // Ensure no path acts as both file and folder
  for (const filePath of seenFiles) {
    folderSet.delete(filePath);
  }

  const language: Language = obj.language === 'c' ? 'c' : 'cpp';
  const rawStandards =
    obj.standards && typeof obj.standards === 'object' && !Array.isArray(obj.standards)
      ? (obj.standards as Record<string, unknown>)
      : {};
  const cppStd = rawStandards.cpp as CompilerStandard;
  const cStd = rawStandards.c as CompilerStandard;
  const standards: Record<Language, CompilerStandard> = {
    cpp: VALID_CPP_STANDARDS.has(cppStd) ? cppStd : 'c++20',
    c: VALID_C_STANDARDS.has(cStd) ? cStd : 'c17',
  };

  const fallbackEntry =
    seenFiles.has(language === 'c' ? 'main.c' : 'main.cpp')
      ? language === 'c'
        ? 'main.c'
        : 'main.cpp'
      : files[0].name;

  const rawEntry = typeof obj.entryFile === 'string' ? isSafeBackupPath(obj.entryFile) : null;
  const entryFile = rawEntry && seenFiles.has(rawEntry) ? rawEntry : fallbackEntry;

  const rawActive = typeof obj.activeFile === 'string' ? isSafeBackupPath(obj.activeFile) : null;
  const activeFile = rawActive && seenFiles.has(rawActive) ? rawActive : entryFile;

  const folders: VirtualFolder[] = Array.from(folderSet)
    .sort((a, b) => a.localeCompare(b))
    .map((path) => createVirtualFolder(path, now));

  const exportedAt = typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date(now).toISOString();

  return {
    ok: true,
    data: {
      exportedAt,
      language,
      standards,
      entryFile,
      activeFile,
      files,
      folders,
    },
  };
}
