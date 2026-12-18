import { createClientId } from './client-id';

export interface Attachment {
  id: string;
  name: string;
  mediaType: string;
  dataUrl: string;
  size: number;
  content?: string;
  truncated?: boolean;
}

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export function readAttachment(file: File): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`无法读取 ${file.name}`));
    reader.onload = async () => {
      try {
        const text = /\.(txt|md|json|csv|js|jsx|ts|tsx|html|css|py|yaml|yml|xml)$/i.test(file.name) ? await file.text() : undefined;
        resolve({ id: createClientId(), name: file.name, mediaType: file.type || 'application/octet-stream',
          size: file.size, dataUrl: String(reader.result), content: text?.slice(0, 60_000), truncated: text !== undefined && text.length > 60_000 });
      } catch { reject(new Error(`无法读取 ${file.name}`)); }
    };
    reader.readAsDataURL(file);
  });
}
