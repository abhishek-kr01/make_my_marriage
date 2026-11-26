const refreshLockName = "mmm-session-refresh";
const refreshPendingKey = "mmm-refresh-pending";

export function rememberRefreshAttempt() {
  try {
    const pending = window.localStorage.getItem(refreshPendingKey);
    if (pending === "1") return "uncertain";
    if (Number(pending) > Date.now()) return "deferred";
    // A tab can close before the server's response reaches the browser.
    window.localStorage.setItem(refreshPendingKey, "1");
    return "ready";
  } catch {
    return "uncertain";
  }
}

export function deferRefreshAttempt(retryAfter: string | null) {
  const seconds = Number(retryAfter);
  const delay = Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 1;
  try {
    window.localStorage.setItem(
      refreshPendingKey,
      String(Date.now() + delay * 1_000),
    );
  } catch {
    // Leave the uncertain marker in place if the deadline cannot be stored.
  }
}

export function clearRefreshAttempt() {
  try {
    window.localStorage.removeItem(refreshPendingKey);
  } catch {
    // Refresh is skipped if the shared marker cannot be maintained.
  }
}

function openLockDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(refreshLockName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("locks");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function withSessionRefreshLock<T>(run: () => Promise<T>) {
  if (navigator.locks) return navigator.locks.request(refreshLockName, run);

  const database = await openLockDatabase();
  try {
    // Read-write transactions on the same store are exclusive across tabs.
    const transaction = database.transaction("locks", "readwrite");
    const store = transaction.objectStore("locks");
    let result: Promise<T> | undefined;
    let settled = false;

    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);

      function keepLock() {
        const request = store.get(refreshLockName);
        request.onsuccess = () => {
          if (!result) {
            result = Promise.resolve().then(run);
            void result.then(
              () => {
                settled = true;
              },
              () => {
                settled = true;
              },
            );
          }
          // Keep a request queued until the network operation settles.
          if (!settled) keepLock();
        };
      }
      keepLock();
    });
    if (!result)
      throw new Error("Session refresh lock ended before acquisition.");
    return await result;
  } finally {
    database.close();
  }
}
