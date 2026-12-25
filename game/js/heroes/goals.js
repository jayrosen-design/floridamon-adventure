// Goals that most animals share.

export const eat = (n, text, hint) => ({ kind: 'eat', need: n, text, hint, nice: 'Well fed' });
export const mate = (text, hint, nice = 'A pair') => ({ kind: 'mate', need: 1, text, hint, nice });
export const bed = (text, hint) => ({ kind: 'bed', need: 1, text, hint });
