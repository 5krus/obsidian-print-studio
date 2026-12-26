import {arrayBufferToBase64, Platform, Component, getLinkpath, MarkdownRenderer, MarkdownView, Modal, Notice, Plugin, PluginSettingTab, TFile, type Editor, type SettingDefinitionItem} from 'obsidian';
import type {DesktopPrinter} from './desktop-printer';
import type {MobilePrinter} from './mobile-printer';
import {DEFAULT_EXPORT_FOLDER,parseExportFolder,saveVaultExport} from './vault-export';
import type {OutputRequest} from './native-print';
import {pageBreakEditor} from './page-break-editor';
import {StudioPanel} from './panel';
import {obsidianUI} from './obsidian-ui';
import {normalizeSettings, type Settings} from './settings';
import {frontmatterBlock, prepareMarkdown, selectedMarkdown} from './template';
import DOMPurify from 'dompurify';
import {resolveVaultImage} from './attachments';
import {serializeRenderedNote} from './rendered-note';
import {removePrintHiddenContent} from './print-visibility';
import {captureNoteFormatting, noteCssClasses} from './note-formatting';
import {dataviewSourcePath,settleDataviewInline} from './dataview-inline';
import {snapshotMermaid} from './mermaid-snapshot';
export default class PrintStudioPlugin extends Plugin {
  studioSettings!:Settings;
  private studios=new Set<PrintModal>();
  async onload() {
    this.studioSettings=normalizeSettings(await this.loadData());
    this.addCommand({id:'preview',name:'Preview & print current note',checkCallback:checking=>{const file=this.app.workspace.getActiveFile();if(file?.extension!=='md')return false;if(!checking)this.openStudio(file);return true;}});
    this.addCommand({id:'preview-selection',name:'Preview & print selected text',editorCheckCallback:(checking,editor,context)=>{const file=context.file;if(file?.extension!=='md' || !selectionOf(editor))return false;if(!checking)this.openStudio(file,{editor,selectionOnly:true});return true;}});
    this.addRibbonIcon('printer','Print Studio',()=>{const file=this.app.workspace.getActiveFile();if(file?.extension==='md')this.openStudio(file);else new Notice('Open a Markdown note to use Print Studio.');});
    this.registerEvent(this.app.workspace.on('file-menu',(menu,file)=>{if(file instanceof TFile && file.extension==='md')menu.addItem(item=>item.setTitle('Open in Print Studio').setIcon('printer').onClick(()=>this.openStudio(file)));}));
    this.registerEvent(this.app.workspace.on('editor-menu',(menu,editor,context)=>{const file=context.file;if(file?.extension==='md' && selectionOf(editor))menu.addItem(item=>item.setTitle('Print selection in Print Studio').setIcon('printer').onClick(()=>this.openStudio(file,{editor,selectionOnly:true})));}));
    this.addSettingTab(new PrintSettings(this));
    this.registerEditorExtension(pageBreakEditor);
  }
  openStudio(file:TFile,options:{editor?:Editor;selectionOnly?:boolean}={}) {
    // Read the selection now: the note's editor is out of reach once the studio is open.
    const view=this.app.workspace.getActiveViewOfType(MarkdownView);
    const editor=options.editor ?? (view && view.file?.path===file.path && view.getMode()==='source'?view.editor:undefined);
    const modal=new PrintModal(this,file,()=>this.studios.delete(modal),editor?selectionOf(editor):'',Boolean(options.selectionOnly));
    this.studios.add(modal);modal.open();
  }
  // An open studio saves its own copy of the presets; the export folder is only changed from the settings tab.
  async saveSettings(settings:Settings){await this.store({...settings,exportFolder:this.studioSettings.exportFolder});}
  async setExportFolder(exportFolder:string){await this.store({...this.studioSettings,exportFolder});}
  private async store(settings:Settings){await this.saveData(settings);this.studioSettings=structuredClone(settings);}
  onunload(){for(const modal of this.studios)modal.close();this.studios.clear();}
}
/** The selected Markdown, without frontmatter; empty when nothing is selected. */
function selectionOf(editor:Editor):string {
  return selectedMarkdown(editor.getValue(),editor.listSelections().map(selection=>({from:editor.posToOffset(selection.anchor),to:editor.posToOffset(selection.head)})));
}
class PrintSettings extends PluginSettingTab {
  constructor(private plugin:PrintStudioPlugin){super(plugin.app,plugin);}
  getSettingDefinitions():SettingDefinitionItem[] {
    return [
      {name:'Print preview',desc:'Open a Markdown note to customize its pages, branding, headers, and footers.',render:setting=>{
        setting.addButton(button=>button.setButtonText('Open Print Studio').onClick(()=>{
          const file=this.app.workspace.getActiveFile();
          if(file?.extension==='md')this.plugin.openStudio(file);else new Notice('Open a Markdown note first.');
        }));
      }},
      {name:'Export folder',desc:'Vault folder for PDFs, HTML and preset backups saved on mobile and Apple Vision Pro. Desktop exports use the system save dialog. Changing this does not move earlier exports.',render:setting=>{
        setting.addText(text=>{
          text.setPlaceholder(DEFAULT_EXPORT_FOLDER).setValue(this.plugin.studioSettings.exportFolder);
          // Commit when editing finishes, so a half-typed path is never saved.
          text.inputEl.addEventListener('change',()=>{
            const folder=parseExportFolder(text.getValue());
            if(folder===null){new Notice('Choose a folder inside this vault. Names cannot start or end with a dot, or contain : * ? " < > |');text.setValue(this.plugin.studioSettings.exportFolder);return;}
            text.setValue(folder);
            if(folder!==this.plugin.studioSettings.exportFolder)this.plugin.setExportFolder(folder).catch(()=>new Notice('Print Studio could not save the export folder.'));
          });
        });
      }},
      {name:'Preset storage',desc:'Presets and logos are saved in this vault. Import or export presets from the print preview to move them between vaults.'},
    ];
  }
}
class PrintModal extends Modal {
  private panel?:StudioPanel;
  private printer?:DesktopPrinter|MobilePrinter;
  private async output(request:OutputRequest) {
    if(this.isClosed)return;
    if(!this.printer) {
      if(Platform.isDesktopApp) {
        const {DesktopPrinter}=await import('./desktop-printer');
        if(this.isClosed)return;
        this.printer=new DesktopPrinter(this.app);
      } else {
        const {MobilePrinter}=await import('./mobile-printer');
        if(this.isClosed)return;
        this.printer=new MobilePrinter(this.contentEl,obsidianUI(this.app).createElement,async (data,title,open)=>{
          const file=await saveVaultExport(this.app.vault,`${title}.pdf`,data,this.plugin.studioSettings.exportFolder);
          new Notice(`PDF saved to ${file.path}. Open it to share or print where supported.`,8000);
          if(open && !this.isClosed){await this.app.workspace.getLeaf(false).openFile(file);this.close();}
        });
      }
    }
    await this.printer.output(request);
  }
  private component=new Component();
  private renderRoot?:HTMLElement;
  private renderQueue=Promise.resolve();
  private renderComponent?:Component;
  private isClosed=false;
  private renderAbort=new AbortController();
  constructor(private plugin:PrintStudioPlugin,private file:TFile,private closed:()=>void,private selectedText='',private startWithSelection=false){super(plugin.app);}
  // Obsidian's Modal has a `selection` of its own; these names must stay distinct from it.
  onOpen(){
    this.modalEl.addClass('ps-modal');this.setTitle('Print Studio');this.titleEl.addClass('ps-modal-title');this.component.load();
    this.renderRoot=this.contentEl.createDiv({cls:'markdown-reading-view'}).createDiv({cls:'ps-render-source markdown-preview-view markdown-rendered'});
    const root=this.contentEl.createDiv();
    this.panel=new StudioPanel(root,{
      ui:obsidianUI(this.app),output:request=>this.output(request),mobileOutput:!Platform.isDesktopApp,
      exportFile:Platform.isDesktopApp?undefined:async(content,name)=>{
        const file=await saveVaultExport(this.app.vault,name,content,this.plugin.studioSettings.exportFolder);new Notice(`Saved to ${file.path}`,8000);
      },
      linuxPrint:Platform.isDesktopApp && Platform.isLinux,settings:this.plugin.studioSettings,
      exportFolder:()=>this.plugin.studioSettings.exportFolder,
      save:s=>this.plugin.saveSettings(s),notify:m=>new Notice(m),
      selectionAvailable:Boolean(this.selectedText),selectionOnly:this.startWithSelection,
      source:options=>new Promise((resolve,reject)=>{
        this.renderQueue=this.renderQueue.catch(()=>{}).then(async()=>{
          try{resolve(await this.renderNote(Boolean(options?.selectionOnly)));}catch(e){reject(e instanceof Error?e:new Error(String(e)));}
        });
      }),
    });
  }
  private async renderNote(selectionOnly=false){
    if(this.isClosed)throw new Error('Print preview was closed.');
    const view=this.app.workspace.getActiveViewOfType(MarkdownView);
    const note=view?.file?.path===this.file.path ? view.editor.getValue() : await this.app.vault.read(this.file);
    // Keep the frontmatter with a selection: note classes and plugin styles depend on it.
    const markdown=selectionOnly && this.selectedText ? frontmatterBlock(note)+this.selectedText : note;
    const root=this.renderRoot!;root.empty();
    const metadata=this.app.metadataCache.getFileCache(this.file)?.frontmatter ?? {};
    root.className='ps-render-source markdown-preview-view markdown-rendered';
    root.classList.add(...noteCssClasses(metadata.cssclasses));
    if(this.renderComponent)this.component.removeChild(this.renderComponent);
    this.renderComponent=this.component.addChild(new Component());
    // Postprocessors (including Fast Text Color) need frontmatter to choose
    // note-specific styles. Remove its generated display only after rendering.
    await MarkdownRenderer.render(this.app,prepareMarkdown(markdown,true),root,this.file.path,this.renderComponent);
    if(this.isClosed)throw new Error('Print preview was closed.');
    root.querySelectorAll(':scope > .frontmatter,:scope > .frontmatter-container').forEach(element=>element.remove());
    // This is the dedicated print render, not the editor or reading-view DOM.
    // Omit hidden images before attachment reads, warnings and checkbox conversion.
    removePrintHiddenContent(root);
    // Resolve inline queries before capturing styles, attachments and the print snapshot.
    const dataview=(this.app as unknown as {plugins?:{plugins?:Record<string,unknown>}}).plugins?.plugins?.['dataview'] as Parameters<typeof settleDataviewInline>[1];
    const pendingInline=await settleDataviewInline(root,dataview,{signal:this.renderAbort.signal,render:{
      component:this.renderComponent,createElement:(tag,cls)=>createEl(tag,{cls}),
      sourcePathFor:code=>dataviewSourcePath(code,root,this.file.path,
        (link,origin)=>this.app.metadataCache.getFirstLinkpathDest(getLinkpath(link),origin)?.path),
    }});
    if(this.isClosed)throw new Error('Print preview was closed.');
    snapshotMermaid(root,(tag,cls)=>createEl(tag,{cls}));
    const warnings:string[]=[];
    if(pendingInline)warnings.push('Some Dataview inline queries did not finish rendering. Check the preview and refresh the note before exporting.');
    const noteResource=this.app.vault.getResourcePath(this.file);
    const lookup={byPath:(path:string)=>this.app.vault.getFileByPath(path),byLink:(link:string)=>this.app.metadataCache.getFirstLinkpathDest(getLinkpath(link),this.file.path)};
    let missing=0;
    for(const img of root.querySelectorAll('img')){
      const src=img.getAttribute('src')??'';if(src.startsWith('data:'))continue;
      const f=resolveVaultImage(img,noteResource,this.file.path,lookup);
      if(!f){missing++;continue;}
      try {const data=await this.app.vault.readBinary(f);if(data.byteLength>10_000_000){missing++;continue;}
        if(f.extension.toLowerCase()==='svg'){const clean=DOMPurify.sanitize(new TextDecoder().decode(data),{USE_PROFILES:{svg:true,svgFilters:true},FORBID_TAGS:['foreignObject','image','use','style'],FORBID_ATTR:['style']});img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(clean);}
        else {const mime=f.extension.toLowerCase().replace('jpg','jpeg');img.src=`data:image/${mime};base64,${arrayBufferToBase64(data)}`;}
      }catch{missing++;}
    }
    // Preserve task state while removing interactive controls from the print document.
    for(const checkbox of root.querySelectorAll<HTMLInputElement>('input[type=checkbox]')){const mark=root.createSpan();mark.className='ps-check';mark.textContent=checkbox.checked?'☑\uFE0E':'☐';checkbox.replaceWith(mark);}
    if(missing)warnings.push(`${missing} remote, missing, or oversized image(s) replaced with placeholders. Use vault attachments for self-contained printing.`);
    if(root.querySelector('.internal-embed:not(.image-embed),.block-language-dataview,.block-language-dataviewjs'))warnings.push('Embedded notes and dynamic plugin blocks may need checking in the preview.');
    const title=typeof metadata.title==='string'?metadata.title:this.file.basename;
    return {html:serializeRenderedNote(root,(tag)=>createEl(tag)),formatting:captureNoteFormatting(root,(tag)=>createEl(tag)),context:{title,vault:this.app.vault.getName(),date:new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric'}).format(new Date()),metadata},warnings};
  }
  onClose(){this.isClosed=true;this.renderAbort.abort();this.printer?.dispose();this.panel?.dispose();this.component.unload();this.contentEl.empty();this.closed();}
}
