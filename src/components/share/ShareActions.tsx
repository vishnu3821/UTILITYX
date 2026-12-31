'use client';

import { CopyButton } from '@/components/tools/ui';
import { Icon } from '@/components/ui/Icon';
import { downloadBlob } from '@/lib/client/download';

export function ShareActions({ title, content }: { title: string; content: string }) {
  const filename = `${title.replace(/[^a-z0-9-_ ]/gi, '').replace(/\s+/g, '-').toLowerCase() || 'shared-result'}.txt`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <CopyButton text={content} label="Copy text" />
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        onClick={() => downloadBlob(filename, new Blob([content], { type: 'text/plain;charset=utf-8' }))}
      >
        <Icon name="Download" size={14} /> Download .txt
      </button>
    </div>
  );
}
