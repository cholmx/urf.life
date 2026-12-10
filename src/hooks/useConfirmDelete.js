import { useConfirm } from './useConfirm';

// Every admin list (sermons, resources/categories, featured buttons,
// rentals, submissions) hand-rolled the same confirm-then-delete-then-
// report-error block. This factors out just that shape - the confirm
// message and what happens on success/error still belong to each caller,
// since those genuinely differ (some show a toast, some set local state,
// one also refetches a related list).
export function useConfirmDelete(deleteFn, message) {
  const confirm = useConfirm();
  return async (id, { onSuccess, onError } = {}) => {
    if (!(await confirm(message))) return;
    try {
      await deleteFn(id);
      onSuccess?.();
    } catch (err) {
      console.error('Error deleting:', err);
      onError?.(err);
    }
  };
}
