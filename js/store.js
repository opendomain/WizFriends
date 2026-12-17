// A tiny single-source-of-truth store. State is replaced, never mutated in place.

export const createStore = (initialState) => {
  let state = initialState;
  const listeners = new Set();

  const getState = () => state;

  /** Apply a patch object, or a function (state) => patch, and notify listeners. */
  const update = (patchOrFn) => {
    const patch = typeof patchOrFn === 'function' ? patchOrFn(state) : patchOrFn;
    if (!patch) return;
    const prev = state;
    state = { ...state, ...patch };
    listeners.forEach((fn) => fn(state, prev));
  };

  const subscribe = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  };

  return { getState, update, subscribe };
};

const shallowEqual = (a, b) => {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => Object.is(a[k], b[k]));
};

/** Run render(state) now and whenever the selected slice of state changes. */
export const watch = (store, select, render) => {
  let last = select(store.getState());
  render(store.getState());
  store.subscribe((state) => {
    const next = select(state);
    if (!shallowEqual(next, last)) {
      last = next;
      render(state);
    }
  });
};
