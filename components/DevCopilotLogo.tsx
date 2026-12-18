import Image from 'next/image';

export default function DevCopilotLogo({ size = 26, className }: { size?: number; className?: string }) {
  return <Image src="/devcopilot-logo.png" alt="" width={size} height={Math.round(size * 90 / 84)} className={className} unoptimized style={{ objectFit: 'contain', flexShrink: 0 }} />;
}
