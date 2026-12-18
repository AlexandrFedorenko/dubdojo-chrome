const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const path = require('node:path');

function harness() {
  const tasks = new Map();
  const ports = [];
  const interruptions = [];
  let operation = { tabId: 7, session: 'original' };
  const runtime = {
    connect() {
      const port = {
        sent: [],
        onMessage: {
          addListener(fn) {
            port.receive = fn;
          },
        },
        onDisconnect: {
          addListener(fn) {
            port.drop = fn;
          },
        },
        postMessage(message) {
          port.sent.push(message);
        },
        disconnect() {
          port.drop();
        },
      };
      ports.push(port);
      return port;
    },
  };
  const context = vm.createContext({
    chrome: { runtime },
    setTimeout(fn, delay) {
      tasks.set(fn, delay);
      return fn;
    },
    clearTimeout(fn) {
      tasks.delete(fn);
    },
  });
  vm.runInContext(readFileSync(path.join(__dirname, '../panel-channel.js'), 'utf8'), context);
  const channel = context.DubDojoPanelChannel.createPanelChannel({
    getRequestId: () => 1,
    getOperation: () => operation,
    onInterrupted() {
      interruptions.push(operation);
      operation = null;
    },
    onMessage() {
      assert.fail('Unexpected message');
    },
    onState() {},
  });
  function advance() {
    assert.equal(tasks.size, 1);
    const [[fn, delay]] = tasks;
    tasks.delete(fn);
    fn();
    return delay;
  }
  return { channel, tasks, ports, interruptions, advance };
}

test('handshake timeouts stop after three retries and preserve the lesson for manual recovery', () => {
  const { channel, ports, tasks, advance, interruptions } = harness();
  channel.post({ type: 'CONNECT' });
  for (const delay of [0, 750, 2000]) {
    assert.equal(advance(), 4000);
    assert.equal(channel.state, 'recovering');
    assert.equal(advance(), delay);
    assert.equal(ports.at(-1).sent[0].interrupted.session, 'original');
  }
  advance();
  assert.equal(channel.state, 'failed');
  assert.equal(tasks.size, 0);
  assert.equal(interruptions.length, 1);
  channel.retry();
  advance();
  const recovered = ports.at(-1);
  assert.equal(recovered.sent[0].interrupted.tabId, 7);
  recovered.receive({ type: 'CHANNEL_READY' });
  assert.equal(channel.state, 'available');
  assert.equal(tasks.size, 0);
  assert.equal(recovered.sent.length, 1);
});

test('hiding the page cancels pending recovery and ignores late messages from the previous port', () => {
  const { channel, ports, tasks } = harness();
  channel.post({ type: 'CONNECT' });
  ports[0].drop();
  channel.close();
  assert.equal(tasks.size, 0);
  ports[0].receive({ type: 'CHANNEL_READY' });
  assert.equal(channel.state, 'closed');
  assert.equal(channel.restore(), true);
  assert.equal(channel.restore(), false);
  channel.post({ type: 'CONNECT' });
  assert.equal(ports[1].sent[0].interrupted, null);
});
