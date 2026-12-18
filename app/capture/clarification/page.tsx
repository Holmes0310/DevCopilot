import DemoWorkbench from '@/components/DemoWorkbench';

export default function ClarificationCapturePage() {
  return <DemoWorkbench
    initialInput={{ text: '你可以帮我做什么？', attachments: [] }}
    capturePlan
  />;
}
