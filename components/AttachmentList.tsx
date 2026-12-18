'use client';

import Image from 'next/image';
import Icon from './Icon';
import type { Attachment } from '@/lib/attachments';
import styles from './DevCopilotHomeComposer.module.css';

export default function AttachmentList({ files, onRemove }: { files: Attachment[]; onRemove?: (id: string) => void }) {
  return <div className={styles.attachments}>
    {files.map(file => <div className={styles.attachment} key={file.id}>
      {file.mediaType.startsWith('image/') && <Image src={file.dataUrl} alt={file.name} width={28} height={28} unoptimized />}
      <span className={styles.fileInfo}><span title={file.name}>{file.name}</span><small>{Math.ceil(file.size / 1024)} KB</small></span>
      {onRemove && <button type="button" aria-label={`移除 ${file.name}`} onClick={() => onRemove(file.id)}><Icon name="x" size={12} /></button>}
    </div>)}
  </div>;
}
