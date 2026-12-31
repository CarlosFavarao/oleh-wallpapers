export type Debouncer<T> = {
  schedule: (value: T) => void;
  flush: () => void;
  cancel: () => void;
};

export function createDebouncer<T>(delayMs: number, fire: (value: T) => void): Debouncer<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { value: T } | undefined;

  const run = () => {
    clearTimeout(timer);
    timer = undefined;
    const current = pending;
    pending = undefined;
    if (current) fire(current.value);
  };

  return {
    schedule(value) {
      clearTimeout(timer);
      pending = { value };
      timer = setTimeout(run, delayMs);
    },
    flush: run,
    cancel() {
      clearTimeout(timer);
      timer = undefined;
      pending = undefined;
    },
  };
}
