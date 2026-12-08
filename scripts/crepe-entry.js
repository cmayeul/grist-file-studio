// The Markdown editor's library, bundled once into vendor/crepe/crepe.mjs (+ crepe.css) by
// scripts/build-crepe.mjs. Not part of the widget's own bundle: the widget imports the built file at
// run time, only when someone opens a Markdown file. Milkdown and Crepe are MIT.
//
// Built from Crepe's builder and the features File Studio uses, not from the all-in-one Crepe class: that class
// imports LaTeX (KaTeX) and AI, which a Markdown file in an Attachments cell has no use for. Images are built in: the page
// only draws them and takes their addresses; where they are stored and how they are shown is the widget's job (views/mdeditor.js).
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/classic.css';
import { CrepeBuilder } from '@milkdown/crepe/builder';
import { blockEdit } from '@milkdown/crepe/feature/block-edit';
import { cursor } from '@milkdown/crepe/feature/cursor';
import { linkTooltip } from '@milkdown/crepe/feature/link-tooltip';
import { imageBlock } from '@milkdown/crepe/feature/image-block';
import { listItem } from '@milkdown/crepe/feature/list-item';
import { placeholder } from '@milkdown/crepe/feature/placeholder';
import { table } from '@milkdown/crepe/feature/table';
import { toolbar } from '@milkdown/crepe/feature/toolbar';
import { topBar } from '@milkdown/crepe/feature/top-bar';
import { replaceAll, callCommand } from '@milkdown/kit/utils';
import { undoCommand, redoCommand } from '@milkdown/kit/plugin/history';
import { commandsCtx, editorViewCtx } from '@milkdown/kit/core';
import { clearTextInCurrentBlockCommand } from '@milkdown/kit/preset/commonmark';
import { imageBlockSchema } from '@milkdown/kit/component/image-block';

/**
 * @param o {root: Element, defaultValue: string, labels: object (feature configs: texts of the menus), onChange(markdown), preview: read-only page without menus}
 * @returns the CrepeBuilder, created: await it with .create() first
 */
export function createEditor({ root, defaultValue = '', configs = {}, onChange = null, preview = false }) {
  const c = new CrepeBuilder({ root, defaultValue });
  c.addFeature(listItem, configs.listItem)
    .addFeature(table, configs.table)
    .addFeature(imageBlock, configs.imageBlock);
  // a preview only shows the page: no menus, toolbars or cursor to type with
  if (!preview) {
    c.addFeature(cursor, configs.cursor)
      .addFeature(linkTooltip, configs.linkTooltip)
      .addFeature(placeholder, configs.placeholder)
      .addFeature(blockEdit, configs.blockEdit)
      .addFeature(toolbar, configs.toolbar)
      .addFeature(topBar, configs.topBar);
  }
  if (onChange) c.on((l) => l.markdownUpdated((_ctx, md) => onChange(md)));
  return c;
}
/** Replace the whole document (the Source tab handing its text back). */
export const setMarkdown = (c, markdown) => c.editor.action(replaceAll(markdown));
export const undo = (c) => c.editor.action(callCommand(undoCommand.key));
export const redo = (c) => c.editor.action(callCommand(redoCommand.key));

/** Empty the block the slash menu was typed in (its "/…" text), before something is put there. */
export const clearBlock = (ctx) => ctx.get(commandsCtx).call(clearTextInCurrentBlockCommand.key);
/** A picture where the cursor is: a block of its own. `src` is the address kept in the Markdown. */
export function insertImage(c, { src, alt = '', caption = '' }) {
  return c.editor.action((ctx) => {
    const view = ctx.get(editorViewCtx);
    const node = imageBlockSchema.type(ctx).create({ src, alt, caption });
    view.dispatch(view.state.tr.replaceSelectionWith(node).scrollIntoView());
  });
}
