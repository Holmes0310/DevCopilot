'use client';

import { Children, isValidElement, useEffect, useState, type ReactNode } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import DevCopilotWorkbenchIcon from './DevCopilotWorkbenchIcon';

function CodeBlock({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState('');
  const code = Children.toArray(children).find(isValidElement<{ children?: ReactNode; className?: string }>);
  const text = String(code?.props.children ?? '');
  const language = /language-([^\s]+)/.exec(code?.props.className ?? '')?.[1] || '代码';
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 2000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  return <div className="code-block-wrapper">
    <div className="code-block-toolbar"><span>{language}</span>
      <button type="button" className="answer-code-copy" aria-label="复制代码" onClick={async () => {
        try { await navigator.clipboard.writeText(text); setNotice('已复制'); }
        catch { setNotice('复制失败，请选中代码复制'); }
      }}><DevCopilotWorkbenchIcon name="Copy" /><span>{notice || '复制'}</span></button>
    </div>
    <div className="code-block-content"><pre className="code-block-code"><code>{text}</code></pre></div>
    {notice && <span className="answer-copy-status" role="status">{notice}</span>}
  </div>;
}

const components: Components = {
  h1: ({ children }) => <h1 className="markdown-h1">{children}</h1>,
  h2: ({ children }) => <h2 className="markdown-h2">{children}</h2>,
  h3: ({ children }) => <h3 className="markdown-h3">{children}</h3>,
  h4: ({ children }) => <h4 className="markdown-h4">{children}</h4>,
  h5: ({ children }) => <h5 className="markdown-h5">{children}</h5>,
  h6: ({ children }) => <h6 className="markdown-h6">{children}</h6>,
  p: ({ children }) => <p className="markdown-p">{children}</p>,
  ul: ({ children }) => <ul className="markdown-ul">{children}</ul>,
  ol: ({ children, start }) => <ol className="markdown-ol" start={start}>{children}</ol>,
  li: ({ children }) => <li className="markdown-li">{children}</li>,
  blockquote: ({ children }) => <blockquote className="markdown-blockquote">{children}</blockquote>,
  hr: () => <hr className="markdown-hr" />,
  table: ({ children }) => <div className="markdown-table-outer-wrapper" tabIndex={0} role="region" aria-label="回答表格"><table className="markdown-table">{children}</table></div>,
  thead: ({ children }) => <thead className="markdown-thead">{children}</thead>,
  tbody: ({ children }) => <tbody className="markdown-tbody">{children}</tbody>,
  tr: ({ children }) => <tr className="markdown-tr">{children}</tr>,
  th: ({ children, style }) => <th className="markdown-th" style={style}>{children}</th>,
  td: ({ children, style }) => <td className="markdown-td" style={style}>{children}</td>,
  code: ({ children, className }) => <code className={className || 'markdown-inline-code'}>{children}</code>,
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  a: ({ children, href }) => <a className="markdown-link" href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
};

export default function AnswerMarkdown({ text }: { text: string }) {
  return <div className="answer-markdown markdown-renderer markdown-renderer-slim"><Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>{text}</Markdown></div>;
}
