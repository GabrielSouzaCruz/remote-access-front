'use strict';

/**
 * SignalingClient
 * Manages the WebSocket connection to the signaling server.
 * Emits events via a simple EventEmitter pattern.
 */
class SignalingClient {
  constructor(serverUrl) {
    this.serverUrl = serverUrl || 'ws://localhost:3000/signal';
    this._ws = null;
    this._listeners = new Map();
    this._reconnectDelay = 1500;
    this._maxReconnectDelay = 30000;
    this._intentionalClose = false;
    this._pingInterval = null;
    this.connected = false;
    this.token = null;
  }

  // ── Connection ──────────────────────────────────────────────────────────────

  connect(token) {
    this.token = token;
    this._intentionalClose = false;
    this._doConnect();
  }

  _doConnect() {
    if (this._ws) {
      this._ws.onclose = null;
      this._ws.close();
    }

    this._ws = new WebSocket(this.serverUrl);

    this._ws.onopen = () => {
      this.connected = true;
      this._reconnectDelay = 1500;
      this._startPing();
      this._emit('connected');
    };

    this._ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        this._dispatch(msg);
      } catch (e) {
        console.error('[SignalingClient] parse error', e);
      }
    };

    this._ws.onclose = (ev) => {
      this.connected = false;
      this._stopPing();
      this._emit('disconnected', { code: ev.code });

      if (!this._intentionalClose) {
        setTimeout(() => {
          this._reconnectDelay = Math.min(this._reconnectDelay * 1.5, this._maxReconnectDelay);
          this._doConnect();
        }, this._reconnectDelay);
      }
    };

    this._ws.onerror = (err) => {
      this._emit('error', err);
    };
  }

  disconnect() {
    this._intentionalClose = true;
    this._stopPing();
    this._ws?.close(1000, 'intentional');
    this.connected = false;
  }

  // ── Send ────────────────────────────────────────────────────────────────────

  send(type, payload = {}) {
    if (this._ws?.readyState !== WebSocket.OPEN) {
      console.warn('[SignalingClient] not connected, dropping:', type);
      return false;
    }
    this._ws.send(JSON.stringify({ type, ...payload }));
    return true;
  }

  // ── Message dispatch ────────────────────────────────────────────────────────

  _dispatch(msg) {
    if (msg.type === 'HEARTBEAT_ACK') return;
    this._emit('message', msg);
    this._emit(msg.type, msg);
  }

  // ── Heartbeat ───────────────────────────────────────────────────────────────

  _startPing() {
    this._pingInterval = setInterval(() => {
      this.send('HEARTBEAT');
    }, 25000);
  }

  _stopPing() {
    clearInterval(this._pingInterval);
  }

  // ── Event emitter ───────────────────────────────────────────────────────────

  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, []);
    this._listeners.get(event).push(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    const list = this._listeners.get(event) || [];
    this._listeners.set(event, list.filter((f) => f !== fn));
  }

  _emit(event, data) {
    (this._listeners.get(event) || []).forEach((fn) => {
      try { fn(data); } catch (e) { console.error('[SignalingClient] listener error', e); }
    });
  }
}

window.SignalingClient = SignalingClient;
