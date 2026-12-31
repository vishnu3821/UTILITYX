import { Suspense } from 'react';
import { PresentationStudio } from '@/components/tools/PresentationStudio';

export const dynamic = 'force-dynamic';

export default function PresentationPreviewPage() {
  return (
    <Suspense fallback={<div className="container-page py-16 text-center text-sm text-muted">Loading Presentation Studio…</div>}>
      <PresentationStudio />
    </Suspense>
  );
}
