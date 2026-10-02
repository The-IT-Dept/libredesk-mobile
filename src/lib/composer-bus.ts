// Hands a macro picked in the macros sheet back to the open conversation's composer.
export type MacroPick = { id: number; text: string; actions: { type: string; value: string[] }[] };

const listeners = new Map<string, (m: MacroPick) => void>();

export const composerBus = {
  listen(uuid: string, fn: (m: MacroPick) => void) {
    listeners.set(uuid, fn);
    return () => {
      if (listeners.get(uuid) === fn) listeners.delete(uuid);
    };
  },
  emit(uuid: string, m: MacroPick) {
    listeners.get(uuid)?.(m);
  },
};
