'use client';

import { useEffect, useRef, useState } from 'react';

interface RecognitionResult {
  [index: number]: { transcript: string };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export default function useVoiceInput(value: string, onChange: (value: string) => void, disabled: boolean) {
  const active = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');

  function abort() {
    const recognition = active.current;
    active.current = null;
    recognition?.abort();
    setListening(false);
  }

  useEffect(() => {
    if (disabled) {
      const recognition = active.current;
      active.current = null;
      recognition?.abort();
      queueMicrotask(() => setListening(false));
    }
  }, [disabled]);
  useEffect(() => {
    return () => {
      const recognition = active.current;
      active.current = null;
      recognition?.abort();
    };
  }, []);

  function toggle() {
    if (disabled) return;
    if (active.current) {
      try { active.current.stop(); } catch { abort(); }
      return;
    }
    const browser = window as SpeechWindow;
    const SpeechRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setNotice('当前浏览器不支持语音识别，请使用支持 Web Speech 的 Chrome 或 Safari，并检查系统听写设置。');
      return;
    }
    const recognition = new SpeechRecognition();
    let failed = false;
    const prefix = value.trimEnd();
    recognition.lang = 'zh-CN';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = event => {
      if (active.current !== recognition) return;
      const transcript = Array.from(event.results, result => result[0]?.transcript ?? '').join('');
      onChange(prefix + (prefix && transcript ? ' ' : '') + transcript);
    };
    recognition.onerror = event => {
      if (active.current !== recognition) return;
      failed = true;
      const errors: Record<string, string> = {
        'not-allowed': '麦克风权限未获允许，请在浏览器或系统设置中允许访问后重试。',
        'service-not-allowed': '浏览器的语音识别服务不可用，请检查听写设置或换用支持的浏览器。',
        'audio-capture': '未检测到可用麦克风，请检查设备连接。',
        'network': '语音识别服务连接失败，请检查网络后重试。',
        'no-speech': '未识别到语音，请再试一次。',
      };
      setNotice(errors[event.error] ?? '语音识别已结束，请点击麦克风重试。');
    };
    recognition.onend = () => {
      if (active.current !== recognition) return;
      active.current = null;
      setListening(false);
      if (!failed) setNotice('听写已结束，请确认文字后发送。');
    };
    active.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setNotice('正在听写，点击麦克风结束。识别文字可编辑后发送。');
    } catch {
      active.current = null;
      setListening(false);
      setNotice('语音识别启动失败，请检查麦克风权限后重试。');
    }
  }
  return { listening, notice, toggle, abort };
}
