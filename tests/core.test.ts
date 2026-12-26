import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,normalizeSettings,normalizePreset,paperSize} from '../src/settings';
import {expandTemplate,frontmatterBlock,prepareMarkdown,selectedMarkdown,stripFrontmatter} from '../src/template';
const context={title:'Proposal <draft>',vault:'Work',date:'13 Sep 2026',metadata:{client:'Acme & Co.',reference:42,confidential:true,nested:{secret:'no'}}};
test('templates expand metadata, branding and real page totals without interpreting markup',()=>{
  assert.equal(expandTemplate('{{company}} / {{title}} / {{page}} of {{pages}} / {{meta:client}}',context,'North',3,12),'North / Proposal <draft> / 3 of 12 / Acme & Co.');
  assert.equal(expandTemplate('{{meta:reference}} {{meta:confidential}} {{meta:nested}} {{meta:missing}} {{unknown}} {{meta:__proto__}}',context,''),'42 true   {{unknown}} ');
});
test('frontmatter is removed only at the start, including CRLF and YAML terminators',()=>{
  assert.equal(stripFrontmatter('---\r\ntitle: Note\r\n---\r\n# Body'),'# Body');
  assert.equal(stripFrontmatter('---\na: 1\n...\nContent'),'Content');
  assert.equal(stripFrontmatter('Introduction\n\n---\n\nSection'),'Introduction\n\n---\n\nSection');
});
test('explicit page breaks preserve fenced examples and ordinary comments',()=>{
  assert.equal(prepareMarkdown('<!-- pagebreak -->\n```html\n<!-- pagebreak -->\n```\n~~~\n<!-- pagebreak -->\n~~~\n<!-- hello -->'),'\n<div class="ps-page-break"></div>\n\n```html\n<!-- pagebreak -->\n```\n~~~\n<!-- pagebreak -->\n~~~\n<!-- hello -->');
});
test('settings reject CSS injection, malformed logos and impossible geometry',()=>{
  const p=normalizePreset({marginTop:-50,marginBottom:Infinity,marginSide:100,fontSize:100,color:'red;}body{display:none}',border:'url(evil)',logo:'data:image/svg+xml;base64,PHN2Zz4=',header:{left:'safe'}});
  assert.equal(p.marginTop,22);assert.equal(p.marginBottom,24);assert.equal(p.marginSide,40);assert.equal(p.fontSize,18);assert.equal(p.color,'#354c49');assert.equal(p.border,'solid');assert.equal(p.logo,'');assert.equal(p.header.left,'safe');
});
test('invalid saved data recovers defaults, duplicate identities and active selection',()=>{
  assert.equal(normalizeSettings(null).presets.length,3);assert.equal(normalizeSettings({presets:[]}).activeId,'classic');
  const restored=normalizeSettings({presets:[{id:'a'},{id:'a'}],activeId:'missing'});assert.equal(restored.activeId,'a');assert.equal(new Set(restored.presets.map(p=>p.id)).size,2);
  const a=defaults(),b=defaults();a.presets[0].header.left='Changed';assert.notEqual(a.presets[0].header.left,b.presets[0].header.left);
});
test('paper dimensions correctly follow size and orientation',()=>{
  const p=defaults().presets[0];assert.deepEqual(paperSize(p),[210,297]);assert.deepEqual(paperSize({...p,paper:'Letter',orientation:'landscape'}),[279.4,215.9]);
});

test('uppercase settings default off and normalize each field independently',()=>{
  const off={left:false,center:false,right:false};
  for(const key of ['headerUppercase','footerUppercase','firstPageHeaderUppercase'] as const) {
    assert.deepEqual(normalizePreset({})[key],off);
    assert.deepEqual(normalizePreset({[key]:{left:true,center:'true',right:1}})[key],{...off,left:true});
    assert.deepEqual(normalizePreset({[key]:null})[key],off);
  }
  const settings=defaults();settings.presets[0].headerUppercase.left=true;
  assert.equal(settings.presets[1].headerUppercase.left,false);
  assert.equal(defaults().presets[0].headerUppercase.left,false);
});

test('recovered preset identities cannot collide with an existing generated-looking identity',()=>{
  const settings=normalizeSettings({presets:[{id:'preset-2'},{id:'x'},{id:'x'}]});
  assert.equal(new Set(settings.presets.map(p=>p.id)).size,3);
});

test('native preparation retains frontmatter for postprocessors without transforming marker examples inside it',()=>{
  const markdown='---\nftcTheme: default\nexample: |\n  ====\n---\n# Body\n\n====\n\nEnd';
  const prepared=prepareMarkdown(markdown,true);
  assert.ok(prepared.startsWith('---\nftcTheme: default\nexample: |\n  ====\n---\n'));
  assert.equal((prepared.match(/ps-page-break/g)??[]).length,1);
  assert.doesNotMatch(prepareMarkdown(markdown),/ftcTheme/);
});
test('selected text keeps document order, leaves out frontmatter and ignores empty selections',()=>{
  const note='---\ncssclasses: wide\n---\n# Title\n\nFirst paragraph.\n\n## Second\n\nLast paragraph.';
  const at=(text:string)=>note.indexOf(text);
  assert.equal(frontmatterBlock(note),'---\ncssclasses: wide\n---\n');assert.equal(frontmatterBlock('# No properties'),'');
  assert.equal(selectedMarkdown(note,[{from:at('First'),to:at('First')+16}]),'First paragraph.');
  // A selection made backwards, and several cursors listed out of order.
  assert.equal(selectedMarkdown(note,[{from:at('Last')+4,to:at('## Second')},{from:at('# Title'),to:at('# Title')+7}]),'# Title\n\n## Second\n\nLast');
  // Selecting from the top of the note must not print its properties as text.
  assert.equal(selectedMarkdown(note,[{from:0,to:at('# Title')+7}]),'# Title');
  assert.equal(selectedMarkdown(note,[{from:2,to:10}]),'');
  assert.equal(selectedMarkdown(note,[{from:5,to:5},{from:at('# Title')+7,to:at('# Title')+9}]),'');
  assert.equal(selectedMarkdown(note,[{from:at('Last'),to:9999}]),'Last paragraph.');
  // The frontmatter goes back in front of a selection so note classes still apply.
  assert.equal(prepareMarkdown(frontmatterBlock(note)+selectedMarkdown(note,[{from:at('## Second'),to:note.length}]),true),'---\ncssclasses: wide\n---\n## Second\n\nLast paragraph.');
});
