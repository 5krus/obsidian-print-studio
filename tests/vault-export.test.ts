import test from 'node:test';
import assert from 'node:assert/strict';
import type {Vault} from 'obsidian';
import {DEFAULT_EXPORT_FOLDER,parseExportFolder,saveVaultExport} from '../src/vault-export';
import {defaults,normalizeSettings} from '../src/settings';

function fakeVault() {
  const files=new Map<string,unknown>();
  const vault={getAbstractFileByPath:(path:string)=>files.get(path),
    createFolder:async(path:string)=>{
      assert.ok(!files.has(path));
      const parent=path.includes('/')?path.slice(0,path.lastIndexOf('/')):'';
      assert.ok(!parent || files.has(parent),`parent of ${path} must exist first`);
      files.set(path,{children:[]});
    },
    create:async(path:string,data:unknown)=>{assert.ok(!files.has(path));files.set(path,data);return {path};},
    createBinary:async(path:string,data:ArrayBuffer)=>{files.set(path,new Uint8Array(data));return {path};}} as unknown as Vault;
  return {files,vault};
}

test('mobile exports preserve existing files, serialize simultaneous saves and copy binary slices',async()=>{
  const {files,vault}=fakeVault();
  await Promise.all([saveVaultExport(vault,'Note.html','first'),saveVaultExport(vault,'Note.html','second')]);
  assert.equal(files.get('Print Studio Exports/Note.html'),'first');
  assert.equal(files.get('Print Studio Exports/Note (1).html'),'second');
  await saveVaultExport(vault,'../note.pdf',new Uint8Array([0,1,2,3]).subarray(1,3));
  assert.deepEqual(files.get('Print Studio Exports/_note.pdf'),new Uint8Array([1,2]));
});

test('mobile exports save into a chosen folder, creating each missing level',async()=>{
  const {files,vault}=fakeVault();
  files.set('Archive',{children:[]});
  await Promise.all([saveVaultExport(vault,'Note.pdf','first','Archive/Print/Exports'),saveVaultExport(vault,'Note.pdf','second','Archive/Print/Exports')]);
  assert.equal(files.get('Archive/Print/Exports/Note.pdf'),'first');
  assert.equal(files.get('Archive/Print/Exports/Note (1).pdf'),'second');
  assert.ok(!files.has(DEFAULT_EXPORT_FOLDER));
});

test('mobile exports refuse a note in place of the folder and fall back from an unusable setting',async()=>{
  const {files,vault}=fakeVault();
  const note={path:'Archive/Exports'};
  files.set('Archive',{children:[]});files.set('Archive/Exports',note);
  await assert.rejects(saveVaultExport(vault,'Note.pdf','x','Archive/Exports'),/is a file, not a folder/);
  assert.equal(files.get('Archive/Exports'),note);
  // A later save still works after a failed one.
  await saveVaultExport(vault,'Note.pdf','x','../outside');
  assert.equal(files.get(`${DEFAULT_EXPORT_FOLDER}/Note.pdf`),'x');
});

test('export folder paths are tidied, and unusable ones are refused',()=>{
  assert.equal(parseExportFolder(''),DEFAULT_EXPORT_FOLDER);
  assert.equal(parseExportFolder('  /  '),DEFAULT_EXPORT_FOLDER);
  assert.equal(parseExportFolder(' Archive \\ Print Exports/ '),'Archive/Print Exports');
  assert.equal(parseExportFolder('Exports'),'Exports');
  for(const bad of ['..','a/../b','.obsidian/exports','a/.hidden','name.','a:b','what?','a|b','x'.repeat(201),undefined,42])
    assert.equal(parseExportFolder(bad),null,String(bad));
});

test('the export folder is stored beside the presets and survives older or damaged settings',()=>{
  const saved=defaults();
  assert.equal(saved.exportFolder,DEFAULT_EXPORT_FOLDER);
  // Settings written before the option existed.
  const {exportFolder:_removed,...older}=saved;
  assert.equal(normalizeSettings(older).exportFolder,DEFAULT_EXPORT_FOLDER);
  assert.equal(normalizeSettings({...saved,exportFolder:'Archive/Exports/'}).exportFolder,'Archive/Exports');
  assert.equal(normalizeSettings({...saved,exportFolder:'.obsidian'}).exportFolder,DEFAULT_EXPORT_FOLDER);
  // The folder is kept even when the presets have to be rebuilt.
  assert.equal(normalizeSettings({presets:[],exportFolder:'Exports'}).exportFolder,'Exports');
  assert.equal(normalizeSettings(saved).presets.length,saved.presets.length);
});
