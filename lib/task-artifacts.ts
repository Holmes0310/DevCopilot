import type { UIMessage } from 'ai';

export type ArtifactKind = 'web' | 'document' | 'code' | 'image';
export interface TaskArtifact {
  id: string; taskId: string; taskTitle: string; path: string; name: string;
  kind: ArtifactKind; updatedAt: number; content?: string;
}
export interface ArtifactTask { id: string; title: string; updatedAt: number; messages: UIMessage[] }

export function collectTaskArtifacts(tasks: ArtifactTask[]): TaskArtifact[] {
  return tasks.flatMap(task => {
    const files = new Map<string, TaskArtifact>();
    for (const message of task.messages) {
      if (message.role !== 'assistant') continue;
      for (const part of message.parts) {
        const tool = part as unknown as { state?: string; toolName?: string; input?: Record<string, unknown>; output?: Record<string, unknown> };
        if (tool.state !== 'output-available' || tool.output?.ok === false || tool.output?.error) continue;
        const name = part.type === 'dynamic-tool' ? tool.toolName : part.type.slice(5);
        const input = tool.input;
        if (typeof input?.path !== 'string') continue;
        const path = input.path;
        if (name === 'write_file' && typeof input.content === 'string') {
          const fileName = path.split('/').pop() || path;
          const kind: ArtifactKind = /\.html?$/i.test(path) ? 'web' : /\.(md|txt|csv|pdf|docx?)$/i.test(path) ? 'document' : /\.(png|jpe?g|webp|svg)$/i.test(path) ? 'image' : 'code';
          files.set(path, { id: `${task.id}:${path}`, taskId: task.id, taskTitle: task.title, path, name: fileName, kind, content: input.content, updatedAt: task.updatedAt });
        } else if (name === 'apply_edit' && files.has(path)) {
          const file = files.get(path)!;
          const canApply = typeof input.search === 'string' && typeof input.replace === 'string' && file.content?.includes(input.search);
          files.set(path, { ...file, content: canApply ? file.content!.replace(input.search as string, input.replace as string) : undefined });
        } else if (name === 'apply_edit_smart' && files.has(path)) {
          files.set(path, { ...files.get(path)!, content: undefined });
        }
      }
    }
    return Array.from(files.values());
  }).sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name));
}
