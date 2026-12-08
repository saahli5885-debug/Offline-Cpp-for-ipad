import test from 'node:test';
import assert from 'node:assert/strict';
import { createVirtualFile, createVirtualFolder } from './vfsHelpers';
import {
  base64ToBytes,
  bytesToBase64,
  createWorkspaceBackupSnapshot,
  getWorkspaceBackupFilename,
  parseWorkspaceBackupJson,
  serializeWorkspaceBackup,
  WORKSPACE_BACKUP_FORMAT,
  WORKSPACE_BACKUP_VERSION,
} from './workspaceBackup';

test('bytesToBase64 and base64ToBytes preserve arbitrary binary payloads including 0x00 and 0x80..0xFF', () => {
  const raw = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) {
    raw[i] = i;
  }
  const encoded = bytesToBase64(raw);
  const decoded = base64ToBytes(encoded);
  assert.equal(decoded.byteLength, 256);
  for (let i = 0; i < 256; i += 1) {
    assert.equal(decoded[i], i);
  }
  assert.equal(bytesToBase64(new Uint8Array(0)), '');
  assert.equal(base64ToBytes('').byteLength, 0);
});

test('workspace backup roundtrip preserves text, binary Uint8Array, empty folders, entry file, and standards', () => {
  const binaryPayload = new Uint8Array([0x00, 0x01, 0x7f, 0x80, 0xfe, 0xff, 0x00, 0x42]);
  const filesMap = {
    'main.cpp': createVirtualFile('main.cpp', '#include <iostream>\n// Привет!\nint main(){return 0;}\n', 1000),
    'lab1/data.bin': createVirtualFile('lab1/data.bin', binaryPayload, 2000),
  };
  const foldersMap = {
    lab1: createVirtualFolder('lab1', 1500),
    'empty/nested': createVirtualFolder('empty/nested', 1600),
  };

  const snapshot = createWorkspaceBackupSnapshot({
    filesMap,
    foldersMap,
    language: 'c',
    standards: { cpp: 'c++23', c: 'c11' },
    entryFile: 'main.cpp',
    activeFile: 'lab1/data.bin',
    exportedAt: '2026-12-06T12:00:00.000Z',
  });

  assert.equal(snapshot.format, WORKSPACE_BACKUP_FORMAT);
  assert.equal(snapshot.version, WORKSPACE_BACKUP_VERSION);
  assert.ok(snapshot.folders.includes('empty/nested'));
  assert.ok(snapshot.folders.includes('empty'));
  assert.ok(snapshot.folders.includes('lab1'));

  const binEntry = snapshot.files.find((f) => f.path === 'lab1/data.bin');
  assert.ok(binEntry);
  assert.equal(binEntry.encoding, 'base64');
  assert.equal(binEntry.isBinary, true);

  const txtEntry = snapshot.files.find((f) => f.path === 'main.cpp');
  assert.ok(txtEntry);
  assert.equal(txtEntry.encoding, 'utf8');

  const json = serializeWorkspaceBackup(snapshot);
  const parsed = parseWorkspaceBackupJson(json);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;

  assert.equal(parsed.data.language, 'c');
  assert.deepEqual(parsed.data.standards, { cpp: 'c++23', c: 'c11' });
  assert.equal(parsed.data.entryFile, 'main.cpp');
  assert.equal(parsed.data.activeFile, 'lab1/data.bin');

  const restoredBin = parsed.data.files.find((f) => f.name === 'lab1/data.bin');
  assert.ok(restoredBin);
  assert.deepEqual(Array.from(restoredBin.bytes), Array.from(binaryPayload));
  assert.equal(restoredBin.isBinary, true);

  const restoredFolders = parsed.data.folders.map((f) => f.path);
  assert.ok(restoredFolders.includes('empty/nested'));
  assert.ok(restoredFolders.includes('lab1'));

  assert.equal(
    getWorkspaceBackupFilename(new Date(2026, 11, 6)),
    'cpp-studio-backup-2026-12-06.json'
  );
});

test('parseWorkspaceBackupJson rejects malformed JSON, wrong format, invalid base64, and path traversal', () => {
  assert.equal(parseWorkspaceBackupJson('{not json').ok, false);
  assert.equal(parseWorkspaceBackupJson('{"format":"other","version":1,"files":[]}').ok, false);
  assert.equal(
    parseWorkspaceBackupJson(
      JSON.stringify({ format: WORKSPACE_BACKUP_FORMAT, version: 99, files: [] })
    ).ok,
    false
  );
  assert.equal(
    parseWorkspaceBackupJson(
      JSON.stringify({
        format: WORKSPACE_BACKUP_FORMAT,
        version: 1,
        files: [{ path: '../evil.cpp', encoding: 'utf8', data: 'x', isBinary: false, updatedAt: 1 }],
      })
    ).ok,
    false
  );
  assert.equal(
    parseWorkspaceBackupJson(
      JSON.stringify({
        format: WORKSPACE_BACKUP_FORMAT,
        version: 1,
        files: [{ path: 'bad.bin', encoding: 'base64', data: '!!!invalid!!!', isBinary: true, updatedAt: 1 }],
      })
    ).ok,
    false
  );
});
