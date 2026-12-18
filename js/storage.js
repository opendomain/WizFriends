// Safe access to localStorage: it can be missing or throw (private mode, sandboxed frames).

const PREFIX = 'wizardcube:';

const backend = (() => {
  try {
    const s = window.localStorage;
    s.getItem(`${PREFIX}probe`);
    return s;
  } catch {
    return null;
  }
})();

export const load = (key, fallback) => {
  try {
    const raw = backend?.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
};

export const save = (key, value) => {
  try {
    backend?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the app keeps working without it */
  }
};

/** Read what the earlier single-file version of the app saved (keys starting with "wc-"), once. */
export const loadLegacy = () => {
  const out = { seen: null, setColors: null, checks: {} };
  if (!backend) return out;
  try {
    for (let k = 0; k < backend.length; k += 1) {
      const key = backend.key(k);
      if (!key?.startsWith('wc-')) continue;
      const raw = backend.getItem(key);
      if (key === 'wc-seen') out.seen = JSON.parse(raw);
      else if (key === 'wc-colors') out.setColors = JSON.parse(raw);
      else if (raw === '1') {
        const easy = key.match(/^wc-pz-(C|T|BG)-(\d+)$/);
        const expert = key.match(/^wc-xp-(S[1-4]|W)-(C|T|BG)-(\d+)$/);
        const traitIndex = (t) => ['C', 'T', 'BG'].indexOf(t);
        if (easy) out.checks[`easy-${traitIndex(easy[1])}-${easy[2]}`] = true;
        else if (expert) out.checks[`expert-${expert[1]}-${traitIndex(expert[2])}-${expert[3]}`] = true;
        else out.checks[key.slice(3)] = true; // checklist boxes: wc-uniform-S1-0 -> uniform-S1-0
      }
    }
  } catch {
    /* ignore unreadable old data */
  }
  return out;
};
