/** A short random id for things stored on this device. Not for anything secret. */
export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
