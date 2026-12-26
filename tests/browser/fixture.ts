import {mermaidSource} from './mermaid-fixture';
import {dataviewSource} from './dataview-fixture';
import {captureNoteFormatting} from '../../src/note-formatting';
import {formattingCss,formattingHtml,paragraphFormattingHtml} from '../formatting-fixture';
import {validationMarkdown,TEST_IMAGE,embeddedNoteHtml,inlineEmbeddedNote,embeddedFigureHtml,printHideHtml} from '../fixtures';
import {serializeRenderedNote} from '../../src/rendered-note';
import {marked} from 'marked';
import {MobilePrinter} from '../../src/mobile-printer';
import {StudioPanel} from '../../src/panel';
import {defaults} from '../../src/settings';
import {prepareMarkdown} from '../../src/template';
import {browserUI} from '../support/ui';
import {tocCss,tocHtml} from '../toc-fixture';
const query=new URLSearchParams(location.search);
const embedRoot=document.createElement('div');embedRoot.innerHTML=embeddedNoteHtml;
const embedHtml=serializeRenderedNote(inlineEmbeddedNote(embedRoot),browserUI.createElement);
const diagram=document.createElement('canvas');diagram.width=2756;diagram.height=2756;
const pen=diagram.getContext('2d')!;pen.strokeStyle='black';pen.lineWidth=20;pen.strokeRect(50,50,2656,2656);
const figureHtml=embeddedFigureHtml(diagram.toDataURL('image/png'));
const settings=defaults();
const preset=settings.presets[0];
const tableRows=Array.from({length:60},(_,i)=>`<tr><td>${i+1}.</td><td>${['Project organisers','Product users','Our employees','Local communities'][i%4]}</td><td>TABLE-ROW-${i} ${'Clear descriptions explain the responsibilities and priorities for each group. '.repeat(2)}</td></tr>`).join('');
const tableHtml=`<table><tbody>${tableRows}</tbody></table><table><tr><td>Reference</td><td>${'LONGREFERENCE'.repeat(80)}</td></tr></table>`;
preset.paper=query.get('paper')==='Letter'?'Letter':'A4';
preset.orientation=query.get('orientation')==='landscape'?'landscape':'portrait';
preset.company='Print Studio test';
preset.header.left='PRINT-CHECK HEADER';
preset.header.right='{{title}}';
preset.footer.left='PRINT-CHECK FOOTER';
preset.footer.center='{{company}}';
preset.footer.right='{{page}} / {{pages}}';
preset.logo=TEST_IMAGE;
if(query.has('dataview') || query.has('mermaid'))preset.formatting=query.get('mode')==='reading'?'reading':query.get('mode')==='text'?'text':'studio';
if(query.has('tables')){preset.fontSize=9;preset.marginSide=15;}
if(query.has('figure')){preset.fontSize=9;preset.lineHeight=1.55;preset.marginTop=27;preset.marginBottom=27;preset.marginSide=15;preset.hideEmbeddedNoteMetadata=true;}
if(query.has('firstPage')) {
  preset.differentFirstPage=true;preset.firstPageMarginTop=55;preset.firstPageLogoHeight=25;preset.logoFirstPageOnly=true;
  preset.firstPageHeader={left:'FIRST-PAGE HEADER',center:'',right:'{{meta:client}}'};
}
if(query.has('overflow')) {
  preset.header.left='Long header text '.repeat(17);preset.footer.right='Long footer text '.repeat(17);
}
if(query.has('uppercase')) {
  preset.header={left:'{{title}}',center:'{{vault}}',right:'{{company}}'};
  preset.footer={left:'{{date}}',center:'{{meta:client}}',right:'Page {{page}} / {{pages}}'};
  preset.firstPageHeader={left:'Prepared for café',center:'{{title}}',right:'{{meta:client}}'};
}
const markdown=query.has('cover')?`${query.has('top')?'TOP-ANCHOR\n\n':''}&&&&\n\n# COVER-TITLE\n\n${query.has('longCover')?Array.from({length:45},(_,i)=>`COVER-ROW-${i} ${'Cover content. '.repeat(15)}\n\n`).join(''):''}Cover subtitle\n\n&&&&\n\nCOVER-AUTHOR${query.has('noBreak')?'':'\n\n====\n\n# BODY-START\n\nBody content.'}`:query.has('overflow')?'<h1>Oversized row</h1><table><tr><td>'+Array.from({length:100},(_,i)=>`Line ${i}<br>`).join('')+'</td></tr></table>':validationMarkdown(preset.logo);
const styleRoot=document.createElement('div');styleRoot.className='ps-render-source markdown-preview-view markdown-rendered formatting-test';
if(query.has('printHide')) {
  styleRoot.innerHTML=printHideHtml;document.body.append(styleRoot);
  preset.formatting=query.get('mode')==='reading'?'reading':query.get('mode')==='text'?'text':'studio';
  preset.headingBreaks=true;
}
if(query.has('formatting')) {
  const style=document.createElement('style');style.textContent=formattingCss;document.head.append(style);
  styleRoot.innerHTML=query.has('toc')?tocHtml:query.has('paragraphs')?paragraphFormattingHtml:formattingHtml;document.body.append(styleRoot);
  preset.formatting=query.get('mode')==='reading'?'reading':query.get('mode')==='studio'?'studio':'text';
  if(query.has('paragraphs')){preset.customCssEnabled=true;preset.customCss='p { text-align: justify; text-indent: 12px; }';}
  if(query.has('toc')){preset.customCssEnabled=true;preset.customCss=tocCss;}
}
window.testReads=0;
const panel=new StudioPanel(document.querySelector('#studio')!,{
  ui:browserUI,settings,mobileOutput:query.has('mobile'),
  selectionAvailable:query.has('selection'),selectionOnly:query.get('selection')==='only',
  source:async options=>{window.testReads++;if(options?.selectionOnly)return {html:await marked.parse('## SELECTED-HEADING\n\nSELECTED-BODY stays with its formatting, **bold** included.'),context:{title:'Print validation',vault:'Test vault',date:'13 Sep 2026',metadata:{client:'Acme'}},warnings:[]};if(query.has('mermaid'))return mermaidSource();if(query.has('dataview'))return dataviewSource(query.has('disabled'));return {formatting:query.has('formatting') || query.has('printHide')?captureNoteFormatting(styleRoot,browserUI.createElement):undefined,html:query.has('tables')?tableHtml:query.has('formatting') || query.has('printHide')?styleRoot.innerHTML:query.has('figure')?figureHtml:query.has('embeds')?embedHtml:await marked.parse(prepareMarkdown(query.has('uppercase')?'# Example\n\nMixed case body stays unchanged.\n\n====\n\nSecond page.':markdown)),context:{title:query.has('uppercase')?'Example':'Print validation',vault:'Test vault',date:'13 Sep 2026',metadata:{client:'Acme'}},warnings:[]};},
  output:async request=>{window.testOutput=request;if(query.has('mobile')){const printer=new MobilePrinter(document.body,browserUI.createElement,async (data,title,open)=>{window.testMobilePDF=Array.from(data);window.testMobileSaved={title,open};});try{const output=printer.output(request);if(query.has('cancelMobile'))printer.dispose();await output;}finally{printer.dispose();}}},
  save:async settings=>{window.testSaved=settings;},
  notify:message=>{window.testNotices.push(message);},
});
declare global {interface Window {testMobilePDF:number[];testMobileSaved:{title:string;open:boolean};testOutput:import('../../src/native-print').OutputRequest;testPanel:StudioPanel;testSaved:unknown;testNotices:string[];testExport:string;testPages:number;testReads:number;}}
window.testPanel=panel;window.testNotices=[];
window.addEventListener('message',event=>{if(event.data?.type==='exported')window.testExport=event.data.html;if(event.data?.type==='ready')window.testPages=event.data.pages;});
