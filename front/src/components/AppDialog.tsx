import React, { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, HelpCircle, Info, X } from 'lucide-react';
import { DialogContext } from './dialog/dialogContext';
import type { DialogContextValue, DialogOptions, DialogTone } from './dialog/dialogContext';
import ModalFrame from './dialog/ModalFrame';

type DialogState = DialogOptions & {
  id: number;
  scope: symbol;
  mode: 'alert' | 'confirm';
  resolve: (value: boolean) => void;
};

const toneStyles: Record<DialogTone, { icon: React.ReactNode; title: string }> = {
  info: { icon: <Info size={18} />, title: '알림' },
  success: { icon: <CheckCircle2 size={18} />, title: '완료' },
  warning: { icon: <AlertTriangle size={18} />, title: '확인 필요' },
  danger: { icon: <AlertTriangle size={18} />, title: '주의' },
};

const normalizeOptions = (options: string | DialogOptions): DialogOptions => {
  if (typeof options === 'string') return { message: options };
  return options;
};

export const DialogProvider = ({ children }: { children: React.ReactNode }) => {
  const [storedDialog, setDialog] = useState<DialogState | null>(null);
  const queue = useRef<DialogState[]>([]);
  const nextId = useRef(0);
  const { key: routeKey, pathname, search, hash } = useLocation();
  const scope = useMemo(() => Symbol(`${routeKey}:${pathname}${search}${hash}`), [routeKey, pathname, search, hash]);
  const dialog = storedDialog?.scope === scope ? storedDialog : null;
  const activeScope = useRef<symbol | null>(scope);
  const titleId = useId(), messageId = useId();

  useLayoutEffect(() => {
    const pending = queue.current;
    activeScope.current = scope;
    return () => {
      activeScope.current = null;
      pending.splice(0).forEach(item => item.resolve(false));
    };
  }, [scope]);

  const openDialog = useCallback((mode: DialogState['mode'], options: string | DialogOptions) => {
    // A response from an abandoned screen must not open a popup on the next one.
    if (activeScope.current !== scope) return Promise.resolve(false);
    const normalized = normalizeOptions(options);
    return new Promise<boolean>((resolve) => {
      const item: DialogState = {
        mode,
        tone: mode === 'confirm' ? 'warning' : 'info',
        confirmLabel: mode === 'confirm' ? '확인' : '좋아요',
        cancelLabel: '취소',
        ...normalized,
        id: ++nextId.current,
        scope,
        resolve,
      };
      queue.current.push(item);
      if (queue.current.length === 1) setDialog(item);
    });
  }, [scope]);

  const value = useMemo<DialogContextValue>(() => ({
    notify: async (options) => {
      await openDialog('alert', options);
    },
    confirm: (options) => openDialog('confirm', options),
  }), [openDialog]);

  const closeDialog = (result: boolean) => {
    if (queue.current[0]?.id !== dialog?.id) return;
    const current = queue.current.shift();
    setDialog(queue.current[0] ?? null);
    current?.resolve(result);
  };

  const tone = dialog?.tone ?? 'info';
  const style = toneStyles[tone];
  const title = dialog?.title ?? style.title;

  return (
    <DialogContext.Provider value={value}>
      {children}
      {dialog && (
        <ModalFrame key={dialog.id} role="alertdialog" aria-labelledby={titleId} aria-describedby={messageId} onDismiss={() => closeDialog(false)}>
          <header className="modal-head">
            <span aria-hidden="true" className={`modal-icon tone-${tone}`}>
              {dialog.mode === 'confirm' && tone === 'warning' ? <HelpCircle size={18} /> : style.icon}
            </span>
            <h2 id={titleId}>{title}</h2>
            <button type="button" onClick={() => closeDialog(false)} className="ui-btn is-ghost is-icon" aria-label="닫기"><X size={18} /></button>
          </header>
          <p id={messageId} className="modal-body whitespace-pre-line text-sm leading-6 text-heading">{dialog.message}</p>
          <footer className="modal-foot">
            {dialog.mode === 'confirm' && (
              <button type="button" data-modal-autofocus className="ui-btn is-lg" onClick={() => closeDialog(false)}>{dialog.cancelLabel}</button>
            )}
            <button type="button" data-modal-autofocus={dialog.mode === 'alert' || undefined}
              className={`ui-btn is-lg ${tone === 'danger' ? 'is-danger' : 'is-primary'}`} onClick={() => closeDialog(true)}>
              {dialog.confirmLabel}
            </button>
          </footer>
        </ModalFrame>
      )}
    </DialogContext.Provider>
  );
};
