import type {Vault} from 'obsidian';
export const DEFAULT_EXPORT_FOLDER='Print Studio Exports';
/**
 * Returns a vault-relative folder path, the default for an empty value, or
 * null when the value cannot be used. Hidden folders are refused because the
 * vault does not index them, so existing exports there could not be detected.
 */
export function parseExportFolder(input:unknown):string|null {
  if(typeof input!=='string')return null;
  const parts=input.replace(/\\/g,'/').split('/').map(part=>part.trim()).filter(Boolean);
  if(!parts.length)return DEFAULT_EXPORT_FOLDER;
  if(parts.some(part=>part.startsWith('.') || part.endsWith('.') || /[:*?"<>|\p{Cc}]/u.test(part)))return null;
  const path=parts.join('/');
  return path.length>200?null:path;
}
// Serialize exports to avoid overwriting or colliding with another open studio.
let queue:Promise<unknown>=Promise.resolve();
export function saveVaultExport(vault:Vault,filename:string,content:string|Uint8Array,exportFolder:string=DEFAULT_EXPORT_FOLDER) {
  const save=async()=>{
    const folder=parseExportFolder(exportFolder)??DEFAULT_EXPORT_FOLDER;
    let parent='';
    for(const part of folder.split('/')) {
      parent=parent?`${parent}/${part}`:part;
      const existing=vault.getAbstractFileByPath(parent);
      if(!existing)await vault.createFolder(parent);
      else if(!('children' in existing))throw new Error(`“${parent}” is a file, not a folder. Choose another export folder in the Print Studio settings.`);
    }
    const name=filename.replace(/[\\/:*?"<>|\p{Cc}]/gu,'_').replace(/^\.+/,'').slice(0,180)||'document';
    const dot=name.lastIndexOf('.');
    const stem=dot>0?name.slice(0,dot):name,extension=dot>0?name.slice(dot):'';
    let path=`${folder}/${name}`,number=1;
    while(vault.getAbstractFileByPath(path))path=`${folder}/${stem} (${number++})${extension}`;
    return typeof content==='string'?vault.create(path,content):vault.createBinary(path,new Uint8Array(content).buffer);
  };
  const result=queue.then(save);queue=result.catch(()=>{});return result;
}
