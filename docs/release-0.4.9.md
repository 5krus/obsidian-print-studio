# Print Studio 0.4.9 — Export a page range or only the selected text

- **Pages:** a new **Export range** section at the top of the left panel has a **Pages** field. Enter `3-5`, `3,6,9` or `7-` to limit Save PDF, Print and Export HTML to those pages, on desktop and mobile. Leave it empty for every page. Exported pages keep the page numbers they have in the full document.
- **Selected text only:** select text in the editor, then right-click it and choose **Print selection in Print Studio**, or run **Print Studio: Preview & print selected text**. Print Studio lays out just that text. If you open Print Studio the usual way with text selected, the same section has a **Selected text only** switch.
- Neither choice is saved with a preset. Implements [#11](https://github.com/5krus/obsidian-print-studio/issues/11).

Select text in the editor (source or live preview); a selection made in reading view is not picked up. Footnotes and reference-style links defined outside the selection are not carried over.

Thanks to @Vis1230 for the suggestion.

Update through **Settings → Community plugins → Check for updates**, then restart Obsidian and reopen Print Studio. Requires Obsidian 1.13.0 or newer; existing presets and logos are preserved.
