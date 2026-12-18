'use client';

import { useId, useRef, useState } from 'react';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';

export default function ApprovalCard({ summary, options, running, errored, interactive, answer, onRespond }: {
  summary: string; options: string[]; running: boolean; errored: boolean;
  interactive: boolean; answer?: string; onRespond?: (text: string) => void;
}) {
  const group = useId();
  const [open, setOpen] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const sending = useRef(false);
  const answered = answer !== undefined;
  const canAct = interactive && !running && !errored && !answered && !submitting && Boolean(onRespond);
  const title = errored ? '确认请求失败' : answered ? '已确认' : running ? '正在整理问题' : '等待确认';
  const selectedIndex = answered ? options.findIndex(option => option.trim() === answer.trim()) : selected;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canAct || selected === null || sending.current || !onRespond) return;
    sending.current = true;
    setSubmitting(true);
    setSubmitError('');
    try { onRespond(options[selected]); }
    catch {
      sending.current = false;
      setSubmitting(false);
      setSubmitError('提交失败，请重试或在下方回复。');
    }
  }

  return <section className={`approval-card ask-user-question-card-container${answered ? ' is-answered' : ''}`}>
    <button type="button" className="ask-user-question-card-header" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span className="ask-user-question-card-header-info">
        <span className={`approval-status-icon${answered ? ' is-complete' : ''}${errored ? ' is-error' : ''}`}>
          <DevCopilotWorkbenchIcon name={errored ? 'Help' : answered ? 'check-small' : 'pending'} size={16} />
        </span>
        <span className="ask-user-question-card-header-text">{title}</span>
      </span>
      <span className="approval-header-meta">{answered ? '已收到你的选择' : '请选择一个方案'}</span>
      <span className={`approval-collapse${open ? ' is-open' : ''}`}><DevCopilotWorkbenchIcon name="Down" size={14} /></span>
    </button>
    {open && <form onSubmit={submit}>
      <div className="ask-user-question-card-content-scrollable">
        <div className="ask-user-question-card-title-section">
          <p className="approval-summary">{summary || '助手需要你的确认。'}</p>
        </div>
        {options.length > 0 && <fieldset className="ask-user-question-single-choice-container" disabled={!canAct}>
          <legend className="approval-sr-only">请选择一个方案</legend>
          {options.map((option, index) => <label key={index} className={`ask-user-question-checkbox-item-container${selectedIndex === index ? ' checked' : ''}${!canAct ? ' disabled' : ''}`}>
            <input className="approval-native-radio" type="radio" name={group} value={index} checked={selectedIndex === index}
              onChange={() => setSelected(index)} />
            <span className="ask-user-question-checkbox-item-checkbox-wrapper" aria-hidden="true">
              <span className={`ask-user-question-checkbox-item-checkbox radio${selectedIndex === index ? ' checked' : ''}`}>
                {selectedIndex === index && <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="8" cy="8" r="8" className="ask-user-question-checkbox-item-radio-circle" />
                  <circle cx="8" cy="8" r="3" className="ask-user-question-checkbox-item-radio-dot" />
                </svg>}
              </span>
            </span>
            <span className="ask-user-question-checkbox-item-content"><span className="approval-option-label">{option}</span></span>
          </label>)}
        </fieldset>}
      </div>
      {errored && <p className="approval-error" role="alert">确认请求格式有误，请在下方回复，助手将重新尝试。</p>}
      {submitError && <p className="approval-error" role="alert">{submitError}</p>}
      <div className="ask-user-question-action-bar-container">
        <span className="approval-hint">{answered ? '你已回复此问题' : options.length ? '选择后点击确认，也可在下方输入意见。' : '请在下方回复你的意见。'}</span>
        {!answered && options.length > 0 && <button type="submit" className="ask-user-question-action-bar-button approval-confirm" disabled={!canAct || selected === null}>
          {submitting ? '正在提交…' : '确认选择'}
        </button>}
      </div>
    </form>}
  </section>;
}
