import React from 'react';

interface BadgeProps {
  status: string;
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({ status, size = 'sm' }) => {
  const s = status ? status.toUpperCase() : 'UNKNOWN';

  let bgClass = 'bg-slate-100 text-slate-700 border-slate-200';

  if (s === 'ACTIVE' || s === 'COMPLETED' || s === 'STORED' || s === 'RESEARCHER_VERIFIED') {
    bgClass = 'bg-emerald-50 text-emerald-800 border-emerald-200';
  } else if (s === 'IN_PROGRESS' || s === 'AUTO_ESTIMATED' || s === 'UPLOADING') {
    bgClass = 'bg-blue-50 text-blue-800 border-blue-200';
  } else if (s === 'REQUIRES_REVIEW' || s === 'NOT_STARTED' || s === 'PENDING_UPLOAD') {
    bgClass = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (s === 'ARCHIVED' || s === 'CANCELLED' || s === 'SKIPPED' || s === 'FAILED') {
    bgClass = 'bg-rose-50 text-rose-800 border-rose-200';
  } else if (s === 'NOT_REVIEWED') {
    bgClass = 'bg-purple-50 text-purple-800 border-purple-200';
  }

  const px = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm';

  return (
    <span className={`inline-flex items-center font-medium rounded-full border ${bgClass} ${px}`}>
      {s.replace(/_/g, ' ')}
    </span>
  );
};
