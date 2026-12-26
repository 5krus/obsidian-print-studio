export const MAX_PAGE_RANGE_LENGTH=200;
export type PageRange={pages?:number[];error?:string};
const hint='Enter page numbers such as 3-5 or 3,6,9.';
/**
 * Reads a page selection such as "3-5", "3,6,9" or "7-" for a document with
 * `total` pages. An empty value selects every page and returns no list. Pages
 * are returned once each, in document order.
 */
export function parsePageRange(input:string,total:number):PageRange {
  const text=input.trim();
  if(!text)return {};
  if(text.length>MAX_PAGE_RANGE_LENGTH || !Number.isSafeInteger(total) || total<1)return {error:hint};
  const selected=new Set<number>();
  for(const part of text.split(/[,;]/)) {
    // Tolerate a trailing or doubled separator while someone is still typing.
    if(!part.trim())continue;
    const match=part.trim().match(/^(\d{1,5})?\s*(?:([-–—])\s*(\d{1,5})?)?$/);
    if(!match || (match[1]===undefined && match[3]===undefined))return {error:hint};
    const first=match[1]===undefined?1:Number(match[1]);
    const last=match[2]===undefined?first:match[3]===undefined?total:Number(match[3]);
    const from=Math.min(first,last),to=Math.max(first,last);
    if(from<1)return {error:'Page numbers start at 1.'};
    if(to>total)return {error:`Page ${to} is past the end. This document has ${total} ${total===1?'page':'pages'}.`};
    for(let page=from;page<=to;page++)selected.add(page);
  }
  if(!selected.size)return {error:hint};
  return {pages:[...selected].sort((a,b)=>a-b)};
}
/** Removes every page that is not listed. Leaves the document alone and returns false if none would remain. */
export function keepPages(root:ParentNode,pages:number[]):boolean {
  const keep=new Set(pages);
  const sheets=[...root.querySelectorAll('.pagedjs_page')];
  if(!sheets.some((_,index)=>keep.has(index+1)))return false;
  sheets.forEach((sheet,index)=>{if(!keep.has(index+1))sheet.remove();});
  return true;
}
