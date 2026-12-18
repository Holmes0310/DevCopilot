'use client';

import { ConfigProvider, Steps } from 'antd';

export type StageStatus = 'pending' | 'active' | 'waiting' | 'done' | 'error' | 'stopped';

export default function TaskStageBar({ stage, status }: {
  stage: number; status: StageStatus;
}) {
  const labels: Record<StageStatus, string> = { pending: '等待中', active: '进行中', waiting: '等待确认', done: '已完成', error: '异常', stopped: '已停止' };
  const items = ['需求输入', '需求澄清与确认', '生成与预览交付'].map((title, index) => {
    const state = index < stage ? 'done' : index === stage ? status : 'pending';
    const stepStatus = state === 'done' ? 'finish' : state === 'error' ? 'error'
      : index === stage && state !== 'pending' ? 'process' : 'wait';
    return {
      title: <span data-stage-status={state} aria-current={index === stage && status !== 'done' ? 'step' : undefined}>{title}</span>,
      description: labels[state],
      status: stepStatus as 'finish' | 'error' | 'process' | 'wait',
    };
  });

  return <section className="conversation-stages" aria-label="任务阶段进度">
    <ConfigProvider theme={{ token: {
      colorPrimary: '#2f74ff', colorText: '#171717', colorTextDescription: '#737373',
      fontFamily: 'var(--sans)', fontSize: 13,
    } }}>
      <Steps current={stage} size="small" responsive={false} items={items} />
    </ConfigProvider>
  </section>;
}
