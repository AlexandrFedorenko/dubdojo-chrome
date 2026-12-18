// A panel can outlive its MV3 service worker. Only an interrupted operation
// needs immediate recovery. An idle panel opens a new port on the next action.
(function (root) {
  const HANDSHAKE_TIMEOUT_MS = 4000;
  const RETRY_DELAYS_MS = [0, 750, 2000];

  function createPanelChannel({ getRequestId, getOperation, onInterrupted, onState, onMessage }) {
    let state = 'available';
    let port = null;
    let ready = false;
    let interrupted = null;
    let attempt = 0;
    let handshakeTimer;
    let retryTimer;

    function detach() {
      const previous = port;
      // Ignore callbacks triggered by disconnect itself.
      port = null;
      ready = false;
      clearTimeout(handshakeTimer);
      previous?.disconnect();
    }

    function scheduleRetry() {
      clearTimeout(retryTimer);
      if (attempt === RETRY_DELAYS_MS.length) {
        state = 'failed';
        onState(state);
        return;
      }
      retryTimer = setTimeout(open, RETRY_DELAYS_MS[attempt++]);
      onState(state);
    }

    function lost() {
      const wasReady = ready;
      detach();
      if (state === 'closed') return;
      if (state !== 'recovering') {
        const operation = getOperation();
        if (wasReady && !operation) return;
        // Save the previous session before stopping the UI clears it.
        interrupted = operation?.session ? operation : null;
        state = 'recovering';
        attempt = 0;
        if (operation) onInterrupted();
      }
      scheduleRetry();
    }

    function open() {
      if (port || state === 'closed') return;
      try {
        const next = chrome.runtime.connect({ name: 'dubdojo-panel' });
        port = next;
        next.onMessage.addListener((message) => {
          if (port !== next) return;
          if (message.type !== 'CHANNEL_READY') {
            onMessage(message);
            return;
          }
          ready = true;
          clearTimeout(handshakeTimer);
          interrupted = null;
          if (state === 'recovering') {
            state = 'available';
            onState(state);
          }
        });
        next.onDisconnect.addListener(() => {
          void chrome.runtime.lastError;
          if (port === next) lost();
        });
        handshakeTimer = setTimeout(() => {
          if (port === next && !ready) lost();
        }, HANDSHAKE_TIMEOUT_MS);
        next.postMessage({ type: 'HELLO', requestId: getRequestId(), interrupted });
      } catch {
        lost();
      }
    }

    function post(message) {
      if (state !== 'available') return;
      if (!port && message.type !== 'STOP' && message.type !== 'PING') open();
      try {
        port?.postMessage({ ...message, requestId: getRequestId() });
      } catch {
        lost();
      }
    }

    function retry() {
      if (state !== 'failed') return;
      state = 'recovering';
      attempt = 0;
      scheduleRetry();
    }

    function close() {
      state = 'closed';
      clearTimeout(retryTimer);
      interrupted = null;
      detach();
    }

    function restore() {
      if (state !== 'closed') return false;
      state = 'available';
      return true;
    }

    return {
      post,
      retry,
      close,
      restore,
      get state() {
        return state;
      },
    };
  }

  root.DubDojoPanelChannel = { createPanelChannel };
})(globalThis);
