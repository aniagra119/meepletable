import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  open?: boolean;
  onClose?: () => void;
  ariaLabel?: string;
  tone?: 'dark' | 'linen';
  maxWidthClass?: string;
  panelClassName?: string;
  backdropClassName?: string;
  children: React.ReactNode;
}

export function Modal({
  open = true,
  onClose,
  ariaLabel,
  tone = 'dark',
  maxWidthClass = 'max-w-lg',
  panelClassName,
  backdropClassName = 'bg-black/80 backdrop-blur-sm',
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const defaultSurface =
    tone === 'linen'
      ? 'rounded-3xl bg-linen text-[#26211b] border border-[#d5cab6] p-4 sm:p-5 shadow-2xl'
      : 'rounded-2xl bg-surface border border-white/[0.12] text-zinc-100 shadow-2xl overflow-hidden';

  return (
    <div
      className={`fixed inset-0 z-50 ${backdropClassName} flex flex-col items-center justify-center p-4 sm:p-6 gap-3`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} ${panelClassName ?? defaultSurface}`}
      >
        {children}
      </div>
    </div>
  );
}

export interface CardLightboxProps {
  open?: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  ariaLabel?: string;
  maxWidthClass?: string;
  footerHint?: string;
  children: React.ReactNode;
}

export function CardLightbox({
  open = true,
  onClose,
  title,
  ariaLabel,
  maxWidthClass = 'max-w-[340px]',
  footerHint = 'Tap backdrop or press Esc to close',
  children,
}: CardLightboxProps) {
  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      ariaLabel={ariaLabel}
      maxWidthClass={maxWidthClass}
      backdropClassName="bg-black/88 backdrop-blur-sm"
      panelClassName="space-y-3"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-zinc-200 font-semibold">
        <div className="min-w-0 truncate">{title}</div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspection"
          className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-zinc-200 border border-white/[0.12] flex items-center justify-center shrink-0 transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {children}

      {footerHint && (
        <div className="text-center text-xs text-zinc-500">{footerHint}</div>
      )}
    </Modal>
  );
}
