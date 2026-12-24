# Source review notes

## Changes addressing the 0.4.0 scorecard

| Finding in 0.4.0 | Follow-up implementation |
| --- | --- |
| Four direct-style assignments | Captured text appearance is now a validated map of CSS declarations. Inheritance and neutral print colours are transformed as data and serialized into scoped export rules. The style-rule exemption has been removed. |
| Ten standard DOM creation calls | The host prepares content, headers, footers and line-break templates through its Obsidian element factory. The isolated renderer clones these inert templates after pagination. The DOM-helper exemptions have been removed. |
| ES5 helpers | The build compiles the pinned PDF-Lib package’s included TypeScript sources for ES2022 instead of bundling its precompiled ES5 entry point. Original assignment-style class-field semantics are retained. PDF and desktop-boundary tests also run against this source build. |
| Missing contributing guide | [CONTRIBUTING.md](../CONTRIBUTING.md) now covers bug reports, changes and output testing. |

Strict local lint checks enable both reported rules as errors with inline suppression disabled. These changes do not establish a new public score; the community service must scan the new source and release assets.

## Remaining capability disclosures

- **Direct filesystem access:** `src/native-print.ts` writes a finished PDF to the save dialog’s selected path. `src/cups-print.ts` writes and removes a private temporary PDF for Linux printing. These paths may be outside the vault, so the vault API is not an equivalent replacement. Neither module reads arbitrary filesystem content.
- **Process execution:** `src/cups-print.ts` launches the fixed programs `lpstat` and `lp` through `execFile`, with separate arguments and no shell. Linux printer selection and direct submission need access to the system printing service. Note text is never evaluated as a command.
- **Malware scan unavailable:** this is a missing scanner result, not a failed malware check; it provides no assurance that a scan passed.

File access and process execution remain real capabilities and deserve disclosure. Replacing them with an equivalent API solely to conceal their use would not improve security. Tests cover temporary-file permissions and cleanup, cancellation, separate command arguments, and blocked print-window navigation.

The directory scan can be previewed before a release with **Review branch** on the entry’s management page, using a branch, tag or commit. See the [official review FAQ](https://docs.obsidian.md/community-directory/faq). Retain asset attestations and reproducible builds for the release.

## Plugin UI

`src/obsidian-ui.ts` supplies Obsidian's `createEl` helper and native components. The panel and HTML sanitizer receive that element factory, including for logo canvases. Presets use `Plugin.loadData()` / `Plugin.saveData()`.

## Isolated print runtime

`src/frame.ts` runs inside an iframe with `sandbox="allow-scripts allow-modals"` and a network-blocking content security policy. Obsidian’s globals remain unavailable. `src/print-structure.ts` constructs content and inert page-furniture templates in the host with Obsidian’s helpers. Only serialized HTML crosses the boundary; the frame receives no host functions or parent DOM access. `src/page-snapshot.ts` clones prepared line-break and line-box templates when freezing the finished export DOM. Inline formatting ancestors are retained, and justified soft wraps are distinguished from explicit breaks and paragraph endings.

## Captured formatting and custom CSS

When Dataview is enabled, pending inline DQL expressions are resolved through its `evaluateInline` and `renderValue` APIs before formatting capture, image handling and serialization. The adapter uses the source note's path (including resolvable embedded-note paths), respects query prefixes and enable/disable settings, and waits for index initialization. It does not substitute raw frontmatter or execute inline JavaScript itself. The wait has a three-second snapshot deadline and is cancelled on modal close; unresolved queries remain visible with a warning, and late adapter results cannot alter the snapshot. The resulting markup still passes through the existing sanitizer and isolated print renderer.

`src/mermaid-snapshot.ts` freezes rendered Mermaid diagrams into self-contained SVG images before general HTML cleanup. It copies a finite set of computed paint and label styles, resolves CSS variables, and retains only local SVG references. A separate DOMPurify pass permits XHTML labels inside these images while removing scripts, animation, external images and active embeds. Stylesheets are discarded after capture. The general note sanitizer and print-frame CSP remain unchanged; the snapshot is used only as an image, so note CSS cannot restyle its internals.

`src/note-formatting.ts` captures computed text styles from an offscreen Obsidian render into a detached clone; it does not rewrite the source note. Captured inline declarations pass a finite text-property allowlist and become declaration maps. Font scaling, inheritance and background defaults are applied to those maps before serialization into export CSS; they do not style the plugin interface.

`src/content-css.ts` parses user CSS with CSS Tree and scopes each selector to note content. It allows text, spacing, borders, white-space and flex declarations, with a finite set of display values. Final `::before` and `::after` decorations are scoped outside `:is()` and only empty, `none` or `normal` content is allowed. At-rules, resource URLs, variables, generated text, other pseudo-elements and positioning are rejected. Unsupported CSS blocks export until corrected or disabled. The frame and exported document retain their network-blocking CSP, and style text is escaped during HTML serialization.

## Mobile output and desktop isolation

The manifest enables mobile installation. `src/main.ts` imports the desktop adapter only inside `Platform.isDesktopApp`. Its Electron, filesystem and CUPS dependencies are not evaluated on mobile; the production-bundle smoke test denies those modules and omits `process` and `Buffer`. Node-module lint exemptions are limited to these desktop modules. Vault images use Obsidian's `arrayBufferToBase64`.

`src/mobile-printer.ts` loads the finished snapshot into an offscreen iframe with `sandbox="allow-same-origin"`, without permission to execute scripts. The snapshot retains its script- and network-blocking CSP. The pinned html2canvas 1.4.1 tree parser and canvas renderer read that inert document directly, avoiding its default `document.write` clone, which loses its origin on WebKit. They capture one page at a time at 2× resolution; PDF-Lib writes page images at the requested physical paper size. The interactive preview keeps its original opaque-origin sandbox. Mobile PDF generation has a timeout, releases canvases between pages and removes its frame on success, failure or closure.

Mobile exports use `Vault.create`/`createBinary` inside **Print Studio Exports** or the vault folder chosen in settings, serialize concurrent saves, and never intentionally overwrite an existing export. No private native bridge, external service, network proxy or system file path is used. The mobile PDF is rasterized, so text selection and exact rendering of all CSS are not promised.

## Desktop printing

`src/native-print.ts` uses Obsidian’s Electron remote bridge to load a finished snapshot in a hidden BrowserWindow. The window has Node integration disabled, context isolation and sandboxing enabled, and the snapshot retains a network-blocking CSP with scripts disabled. Links cannot open windows or navigate the print document. Images and fonts finish loading before output. The window and Blob URL are cleaned up on completion, failure, or studio close.

PDF output uses an explicit paper size and `preferCSSPageSize: true`; Linux Print prepares the same PDF and shows an Obsidian printer/copies dialog, avoiding the crashing native print dialog. The desktop-only CUPS adapter discovers queues with `lpstat` and submits confirmed jobs with `lp`, explicit media/orientation, fit-to-page, and single-sided options. Commands use `execFile` argument arrays, bounded output/timeouts, and no shell. Temporary directories are private and the PDF is removed on success or failure. On other desktop platforms, the physical print dialog receives matching paper size, orientation, scale, and margins. These are separate actions because system printer defaults must not determine saved PDF dimensions. See [Electron’s printing API](https://www.electronjs.org/docs/latest/api/web-contents#contentsprinttopdfoptions).

## Automated tests

`tests/support` provides browser controls and CSS for unit and Chromium/PDF tests without requiring a running Obsidian app. The test fixture contains synthetic content and is a separate build entry point, excluded from `main.js` and installer assets. These test adapters necessarily use standard browser DOM APIs.

The standalone sample demo and its browser preference storage were removed from the tracked project in 0.3.3. Building, testing and releasing from a fresh checkout requires no local demo files. Earlier releases and their source history retain the code reviewed for those versions.

`src/pdf-output.ts` uses PDF-Lib to normalize Chromium’s rounded paper dimensions and add viewer print preferences. It replaces only the known Skia sRGB image profile with DeviceRGB; image samples, transparency masks, text, and other profiles are retained. [CUPS option documentation](https://openprinting.github.io/cups/doc/options.html) defines the submitted media and scaling options.
