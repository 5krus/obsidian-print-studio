# Print Studio 0.4.8 — Choose where mobile exports are saved

- **Export folder:** a new setting under **Settings → Print Studio → Export folder** chooses the vault folder for PDFs, HTML and preset backups saved on mobile and Apple Vision Pro. Nested folders such as `Archive/Exports` work and are created on the first save. The default is still **Print Studio Exports**, and clearing the field returns to it. Implements [#9](https://github.com/5krus/obsidian-print-studio/issues/9).
- Earlier exports stay where they are when you change the folder; move them in the file explorer if you want them together.
- Desktop is unchanged: it saves through the system dialog.

If a vault syncs to a device that is still on 0.4.7, that device resets the folder to the default when it saves settings. Update every device to keep your choice.

Thanks to @nickbirch51 for the suggestion.

Update through **Settings → Community plugins → Check for updates**, then restart Obsidian and reopen Print Studio. Requires Obsidian 1.13.0 or newer; existing presets and logos are preserved.
