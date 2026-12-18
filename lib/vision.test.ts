import { describe, it, expect } from 'vitest';
import {
  isMultimodalModel,
  extractTestCode,
  decodeImageInput,
  tokensPerSecond,
} from './vision';

describe('isMultimodalModel — only image-capable models see the screenshot', () => {
  it('treats Qwen VL variants as multimodal', () => {
    expect(isMultimodalModel('qwen3-vl-plus')).toBe(true);
    expect(isMultimodalModel('qwen-vl-max')).toBe(true);
  });
  it('treats text-only models as non-multimodal', () => {
    expect(isMultimodalModel('qwen-plus')).toBe(false);
    expect(isMultimodalModel('qwen-turbo')).toBe(false);
  });
});

describe('decodeImageInput — accepts raw base64 and data URIs', () => {
  it('passes raw base64 through with a default media type', () => {
    expect(decodeImageInput('aGVsbG8=')).toEqual({ base64: 'aGVsbG8=', mediaType: 'image/png' });
  });
  it('splits a data URI into payload + media type', () => {
    expect(decodeImageInput('data:image/jpeg;base64,/9j/4AAQ')).toEqual({
      base64: '/9j/4AAQ',
      mediaType: 'image/jpeg',
    });
  });
  it('trims surrounding whitespace', () => {
    expect(decodeImageInput('  aGk=  ').base64).toBe('aGk=');
  });
});

describe('extractTestCode — strips markdown fences the model sometimes adds', () => {
  it('returns plain code unchanged', () => {
    expect(extractTestCode("import { test } from '@playwright/test';")).toBe(
      "import { test } from '@playwright/test';",
    );
  });
  it('unwraps a fenced block with a language tag', () => {
    expect(extractTestCode('```ts\nconst a = 1;\n```')).toBe('const a = 1;');
  });
  it('unwraps a fenced block without a language tag', () => {
    expect(extractTestCode('```\nconst b = 2;\n```')).toBe('const b = 2;');
  });
});

describe('tokensPerSecond — throughput for the speed panel', () => {
  it('computes tokens per second from elapsed ms', () => {
    expect(tokensPerSecond(1000, 1000)).toBe(1000);
    expect(tokensPerSecond(500, 250)).toBe(2000);
  });
  it('never divides by zero', () => {
    expect(Number.isFinite(tokensPerSecond(10, 0))).toBe(true);
  });
});
