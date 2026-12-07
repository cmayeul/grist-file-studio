// The Markdown editor's library, bundled once into vendor/crepe/crepe.mjs (+ crepe.css) by
// scripts/build-crepe.mjs. Not part of the widget's own bundle: the widget imports the built file at
// run time, only when someone opens a Markdown file. Milkdown and Crepe are MIT.
//
// Built from Crepe's builder and the features File Studio uses, not from the all-in-one Crepe class: that class
// imports LaTeX (KaTeX), AI and image upload, which a Markdown file in an Attachments cell has no use for.
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/classic.css';
import { CrepeBuilder } from '@milkdown/crepe/builder';
import { blockEdit } from '@milkdown/crepe/feature/block-edit';
import { cursor } from '@milkdown/crepe/feature/cursor';
import { linkTooltip } from '@milkdown/crepe/feature/link-tooltip';
import { listItem } from '@milkdown/crepe/feature/list-item';
import { placeholder } from '@milkdown/crepe/feature/placeholder';
import { table } from '@milkdown/crepe/feature/table';
import { toolbar } from '@milkdown/crepe/feature/toolbar';
import { topBar } from '@milkdown/crepe/feature/top-bar';
import { replaceAll, callCommand } from '@milkdown/kit/utils';
import { undoCommand, redoCommand } from '@milkdown/kit/plugin/history';

/**
 * @param o {root: Element, defaultValue: string, labels: object (feature configs: texts of the menus), onChange(markdown)}
 * @returns the CrepeBuilder, created: await it with .create() first
 */
export function createEditor({ root, defaultValue = '', configs = {}, onChange = null }) {
  const c = new CrepeBuilder({ root, defaultValue });
  c.addFeature(listItem, configs.listItem)
    .addFeature(cursor, configs.cursor)
    .addFeature(linkTooltip, configs.linkTooltip)
    .addFeature(placeholder, configs.placeholder)
    .addFeature(table, configs.table)
    .addFeature(blockEdit, configs.blockEdit)
    .addFeature(toolbar, configs.toolbar)
    .addFeature(topBar, configs.topBar);
  if (onChange) c.on((l) => l.markdownUpdated((_ctx, md) => onChange(md)));
  return c;
}
/** Replace the whole document (the Source tab handing its text back). */
export const setMarkdown = (c, markdown) => c.editor.action(replaceAll(markdown));
export const undo = (c) => c.editor.action(callCommand(undoCommand.key));
export const redo = (c) => c.editor.action(callCommand(redoCommand.key));
