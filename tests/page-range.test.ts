import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {keepPages,parsePageRange} from '../src/page-range';
import {frameCommand} from '../src/messages';

test('page ranges accept single pages, ranges and open ends, in document order without repeats',()=>{
  assert.deepEqual(parsePageRange('',9),{});
  assert.deepEqual(parsePageRange('   ',9),{});
  assert.deepEqual(parsePageRange('3-5',9),{pages:[3,4,5]});
  assert.deepEqual(parsePageRange('3,6,9',9),{pages:[3,6,9]});
  assert.deepEqual(parsePageRange(' 9, 1 ; 4 - 2 ,2',9),{pages:[1,2,3,4,9]});
  assert.deepEqual(parsePageRange('7-',9),{pages:[7,8,9]});
  assert.deepEqual(parsePageRange('-2',9),{pages:[1,2]});
  assert.deepEqual(parsePageRange('2–3, 5—6',9),{pages:[2,3,5,6]});
  assert.deepEqual(parsePageRange('3,',9),{pages:[3]});
  assert.deepEqual(parsePageRange('1-9',9),{pages:[1,2,3,4,5,6,7,8,9]});
});

test('page ranges explain pages outside the document and reject anything else',()=>{
  assert.match(parsePageRange('10',9).error!,/Page 10 is past the end. This document has 9 pages\./);
  assert.match(parsePageRange('2-12',9).error!,/Page 12 is past the end/);
  assert.match(parsePageRange('2',1).error!,/has 1 page\./);
  assert.match(parsePageRange('0',9).error!,/start at 1/);
  for(const input of ['abc','3-5-7','-','3..5','1.5','3 5','١',',','999999','x'.repeat(201)])assert.match(parsePageRange(input,9).error!,/such as 3-5 or 3,6,9/,input);
  // Without a finished preview there is nothing to select from, and an open range must not run away.
  for(const total of [0,-1,NaN,Infinity])assert.ok(parsePageRange('2-',total).error);
});

test('an export keeps only the chosen pages, with the numbers they have in the full document',()=>{
  const dom=new JSDOM('<div class="pagedjs_pages">'+[1,2,3,4].map(n=>`<div class="pagedjs_page"><span class="ps-slot">${n} / 4</span><p>BODY-${n}</p></div>`).join('')+'</div>');
  const root=dom.window.document.documentElement;
  assert.equal(keepPages(root,[9]),false);
  assert.equal(root.querySelectorAll('.pagedjs_page').length,4,'A selection with no pages must not empty the document');
  assert.equal(keepPages(root,[2,4,9]),true);
  assert.deepEqual([...root.querySelectorAll('.pagedjs_page')].map(page=>page.textContent),['2 / 4BODY-2','4 / 4BODY-4']);
  dom.window.close();
});

test('output commands carry a page list only when it is well formed',()=>{
  assert.deepEqual(frameCommand({type:'pdf',token:'t'}),{type:'pdf',token:'t'});
  assert.deepEqual(frameCommand({type:'export',token:'t',pages:[3,5]}),{type:'export',token:'t',pages:[3,5]});
  for(const pages of [null,'3',[],[0],[1.5],['2'],[2,2],[10001],Array.from({length:10001},(_,index)=>index+1)])assert.equal(frameCommand({type:'print',token:'t',pages}),undefined);
});
