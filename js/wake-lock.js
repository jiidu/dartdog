/** Keeps the screen on during a match: there can be minutes between touches. */
export function keepScreenOn() {
  // Missing in some browsers and on pages that are not served over HTTPS or from localhost.
  if (!navigator.wakeLock) {
    return () => {};
  }
  let lock = null;
  let isActive = true;

  async function request() {
    if (!isActive || document.visibilityState !== 'visible') {
      return;
    }
    try {
      lock = await navigator.wakeLock.request('screen');
      if (!isActive) {
        await lock.release();
      }
    } catch (error) {
      // For example battery saver: the match works, only the screen may dim.
      console.warn('Could not keep the screen on', error);
    }
  }

  // The browser drops the lock whenever the page is hidden.
  document.addEventListener('visibilitychange', request);
  request();
  return () => {
    isActive = false;
    document.removeEventListener('visibilitychange', request);
    lock?.release();
  };
}
