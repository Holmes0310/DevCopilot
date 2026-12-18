import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import './globals.css';
import './workbench.css';

const inter = Inter({ variable: '--font-sans', subsets: ['latin'] });
const spaceGrotesk = Space_Grotesk({ variable: '--font-display', subsets: ['latin'] });
const jetbrainsMono = JetBrains_Mono({ variable: '--font-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'DevCopilot.agent · 智能编程助手',
  description: '在独立云沙箱中制定计划、编写代码并实时预览的智能编程助手',
  icons: {
    icon: { url: '/devcopilot-logo.png', type: 'image/png' },
    shortcut: '/devcopilot-logo.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} h-full`}>
      <body className="h-full antialiased">{children}<script src="https://mcp.figma.com/mcp/html-to-design/capture.js" async /></body>
    </html>
  );
}
