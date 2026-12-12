import { lazy, Suspense, useRef, useState } from 'react';
import type { TryOnMaterial } from '../../constants/tryOnMaterials';
import { ErrorBoundary } from '../../components/ErrorBoundary';

const PoseOptions = lazy(() => import('./TwoPersonPoseOptions'));

export interface PoseBrowserProps {
  poses: TryOnMaterial[];
  selectedId: string;
  onSelect: (id: string) => void;
  zh: boolean;
  disabled: boolean;
}

export default function TwoPersonPoseBrowser(props: PoseBrowserProps) {
  const { poses, zh } = props;
  const details = useRef<HTMLDetailsElement>(null);
  const [visited, setVisited] = useState(false);
  return (
    <details
      ref={details}
      className="multi-pose-browser"
      onToggle={(event) => {
        if (event.currentTarget.open) setVisited(true);
      }}
    >
      <summary className="theme-ink">
        {zh ? `看圖挑選姿勢（${poses.length} 款）` : `Browse poses (${poses.length})`}
      </summary>
      {visited && (
        <ErrorBoundary
          fallback={
            <p role="alert">
              {zh
                ? '無法載入圖片，請從選單挑選姿勢。'
                : 'Unable to load previews. Choose a pose from the list.'}
            </p>
          }
        >
          <Suspense fallback={<p role="status">{zh ? '載入中…' : 'Loading…'}</p>}>
            <PoseOptions
              {...props}
              onSelect={(id) => {
                props.onSelect(id);
                if (details.current) {
                  details.current.open = false;
                  details.current.querySelector('summary')?.focus();
                }
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </details>
  );
}
