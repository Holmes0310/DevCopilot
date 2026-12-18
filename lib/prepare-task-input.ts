import { taskInputText, type TaskInput } from './task-input';

export async function prepareTaskInput(input: TaskInput, qwenKey?: string, signal?: AbortSignal): Promise<string> {
  const images = input.attachments.filter(file => file.dataUrl?.startsWith('data:image/'));
  if (!images.length) return taskInputText(input);
  const response = await fetch('/api/attachments/recognize', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ images: images.map(file => ({ name: file.name, dataUrl: file.dataUrl })), instructions: input.text.slice(0, 120_000), keys: qwenKey ? { qwen: qwenKey } : undefined }),
  });
  const result = await response.json();
  if (!response.ok || typeof result.summary !== 'string') throw new Error(result.error || '图片识别失败，请重试。');
  const attachments = input.attachments.map(file => images.includes(file) ? { ...file, content: '图片已通过千问视觉模型识别，内容见图片识别摘要。' } : file);
  return `${taskInputText({ ...input, attachments })}\n\n图片识别摘要\n${result.summary}`;
}
