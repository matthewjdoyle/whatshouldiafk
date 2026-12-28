import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { MethodSource } from '../calculations/profit';
import { openExternalUrl } from './methodPresentation';

export const MethodSourceLink: React.FC<{ source: MethodSource; className?: string }> = ({ source, className = '' }) => (
  <a
    href={source.url}
    target="_blank"
    rel="noopener noreferrer"
    onClick={(event) => {
      if ('__TAURI_INTERNALS__' in window) {
        event.preventDefault();
        void openExternalUrl(source.url);
      }
    }}
    className={`inline-flex items-center gap-1 font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent rounded ${className}`}
  >
    <span>{source.label}</span>
    <ExternalLink aria-hidden="true" className="w-3 h-3 shrink-0" />
  </a>
);

export const MethodNotesContent: React.FC<{
  notes?: string;
  source?: MethodSource;
  size?: 'xs' | 'sm';
  className?: string;
}> = ({ notes, source, size = 'xs', className = '' }) => {
  if (!notes && !source) return null;
  const textSize = size === 'sm' ? 'text-sm' : 'text-xs';
  return (
    <div className={`${textSize} leading-relaxed text-sub space-y-1.5 ${className}`}>
      {notes && <p>{notes}</p>}
      {source && (
        <div>
          <MethodSourceLink source={source} />
        </div>
      )}
    </div>
  );
};
