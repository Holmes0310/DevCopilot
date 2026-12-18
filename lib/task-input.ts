import { createClientId } from './client-id';

export type ExecutionMode = 'demo' | 'real';

export interface TaskAttachment {
  id: string;
  name: string;
  size: number;
  content?: string;
  truncated?: boolean;
  mediaType?: string;
  dataUrl?: string;
}

export interface TaskInput {
  text: string;
  attachments: TaskAttachment[];
}

export const ATTACHMENT_ACCEPT = '.txt,.md,.json,.csv,.js,.jsx,.ts,.tsx,.html,.css,.py,.yaml,.yml,.xml,.pdf,.doc,.docx,.zip,.png,.jpg,.jpeg,.webp';
export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const TEXT_EXTENSION = /\.(txt|md|json|csv|js|jsx|ts|tsx|html|css|py|yaml|yml|xml)$/i;
const TEXT_LIMIT = 60_000;

export async function readTaskAttachments(files: File[], existing: TaskAttachment[]): Promise<{ attachments: TaskAttachment[]; errors: string[] }> {
  const attachments = [...existing];
  const errors: string[] = [];
  for (const file of files) {
    const extension = '.' + file.name.split('.').at(-1)?.toLowerCase();
    if (!ATTACHMENT_ACCEPT.split(',').includes(extension)) { errors.push(`${file.name} 的格式暂不支持`); continue; }
    if (!file.size || file.size > MAX_ATTACHMENT_BYTES) { errors.push(`${file.name} 需为非空文件且不超过 10 MB`); continue; }
    if (attachments.some(item => item.name === file.name && item.size === file.size)) { errors.push(`${file.name} 已添加`); continue; }
    if (attachments.length >= MAX_ATTACHMENTS) { errors.push('每次最多添加 5 个附件'); break; }
    try {
      const text = TEXT_EXTENSION.test(file.name) ? await file.text() : undefined;
      const dataUrl = /^image\/(png|jpeg|webp)$/.test(file.type) ? await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('图片读取失败'));
        reader.readAsDataURL(file);
      }) : undefined;
      attachments.push({ id: createClientId(), name: file.name, size: file.size,
        mediaType: file.type, dataUrl, content: text?.slice(0, TEXT_LIMIT), truncated: text !== undefined && text.length > TEXT_LIMIT });
    } catch { errors.push(`${file.name} 读取失败，请重新选择`); }
  }
  return { attachments, errors };
}

export function taskInputText(input: TaskInput): string {
  if (!input.attachments.length) return input.text.trim();
  return [input.text.trim(), '附件上下文', ...input.attachments.map(file => [
    `${file.name}（${Math.ceil(file.size / 1024)} KB）`,
    file.content !== undefined ? `${file.content}${file.truncated ? '\n[内容过长，仅提供前 60000 个字符]' : ''}`
      : '[仅提供文件信息，未解析文件内容。请先向用户确认所需信息。]',
  ].join('\n'))].join('\n\n');
}
