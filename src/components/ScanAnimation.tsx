import type { CSSProperties } from 'react';

interface ScanAnimationProps {
  message: string;
}

const LINE_INDICES = [0, 1, 2, 3, 4, 5, 6, 7];

export function ScanAnimation({ message }: ScanAnimationProps) {
  return (
    <div className="scan">
      <div className="doc" aria-hidden="true">
        {LINE_INDICES.map((n) => (
          <i key={n} style={{ '--n': n } as CSSProperties} />
        ))}
        <span className="beam" />
      </div>
      <p role="status">{message}</p>
    </div>
  );
}
