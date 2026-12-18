import type { UIMessage } from 'ai';
import type { TouchedFile } from './types';

export function completedFiles(messages: UIMessage[]): TouchedFile[] {
  const files = new Map<string, TouchedFile>();
  for (const message of messages) {
    if (message.role !== 'assistant') continue;
    for (const part of message.parts) {
      const tool = part as unknown as Record<string, unknown>;
      // Partial tool JSON may contain megabytes of growing code. Render it once
      // the write succeeds, rather than rebuilding the diff on every token.
      if (tool.state !== 'output-available') continue;
      const name = part.type === 'dynamic-tool' ? tool.toolName : part.type.slice(5);
      const input = tool.input as Record<string, unknown> | undefined;
      const output = tool.output as Record<string, unknown> | undefined;
      if (typeof input?.path !== 'string' || output?.ok === false || output?.error) continue;
      const path = input.path;
      if (name === 'write_file' && typeof input.content === 'string') {
        files.set(path, { path, op: 'write', content: input.content });
      } else if (name === 'apply_edit' && typeof input.search === 'string' && typeof input.replace === 'string') {
        files.set(path, { path, op: 'edit', search: input.search, replace: input.replace });
      } else if (name === 'apply_edit_smart') {
        files.set(path, { path, op: 'smart', edit: input.edit as string,
          model: output?.model as string | undefined, linesChanged: output?.linesChanged as number | undefined,
          updatedLines: output?.updatedLines as number | undefined });
      }
    }
  }
  return Array.from(files.values());
}

export function sameFiles(a: TouchedFile[], b: TouchedFile[]): boolean {
  return a.length === b.length && a.every((file, index) => {
    const next = b[index];
    return file.path === next.path && file.op === next.op && file.content === next.content
      && file.search === next.search && file.replace === next.replace && file.edit === next.edit
      && file.model === next.model && file.updatedLines === next.updatedLines && file.linesChanged === next.linesChanged;
  });
}
