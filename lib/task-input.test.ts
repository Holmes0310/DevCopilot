import { expect, it } from 'vitest';
import { MAX_ATTACHMENT_BYTES, readTaskAttachments, taskInputText } from './task-input';

it('keeps valid files when a batch includes duplicates, unsupported formats or oversized files', async () => {
  const file = new File(['需求'], 'prd.md');
  const large = new File(['x'], 'large.zip');
  Object.defineProperty(large, 'size', { value: MAX_ATTACHMENT_BYTES + 1 });
  const result = await readTaskAttachments([file, file, new File(['x'], 'unknown.exe'), large], []);
  expect(result.attachments).toHaveLength(1);
  expect(result.attachments[0].content).toBe('需求');
  expect(result.errors).toHaveLength(3);
});

it('limits file count and text context and explicitly identifies metadata-only files', async () => {
  const result = await readTaskAttachments([new File(['a'.repeat(60_001)], 'long.txt'), new File(['pdf'], 'reference.pdf')], []);
  expect(result.attachments[0].content).toHaveLength(60_000);
  expect(result.attachments[0].truncated).toBe(true);
  expect(result.attachments[1].content).toBeUndefined();
  expect(taskInputText({ text: '开发报名页', attachments: result.attachments })).toContain('未解析文件内容');
  const batch = await readTaskAttachments(Array.from({ length: 6 }, (_, index) => new File(['a'], `${index}.txt`)), []);
  expect(batch.attachments).toHaveLength(5);
  expect(batch.errors).toContain('每次最多添加 5 个附件');
});
