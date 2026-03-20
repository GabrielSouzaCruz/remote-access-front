'use strict';

/**
 * AppState — lightweight reactive state for the renderer.
 * Components subscribe to slices and re-render on change.
 */
class AppState {
  constructor() {
    this._state = {
      screen: 'home',          // 'home' | 'host' | 'client' | 'connecting' | 'session'
      mode: null,              // 'host' | 'client'
      deviceId: null,
      token: null,
      sessionId: null,
      signalingStatus: 'disconnected', // 'disconnected' | 'connecting' | 'connected'
      hostStatus: 'offline',   // 'offline' | 'ready' | 'connected'
      connectionStatus: 'idle', // 'idle' | 'waiting' | 'connecting' | 'active' | 'error'
      incomingRequest: null,   // { sessionId, clientId, clientMeta }
      error: null,
      serverUrl: 'ws://localhost:3000/signal',
      apiUrl: 'http://localhost:3000',
      stats: { rtt: null, fps: null, bytesSent: 0, bytesReceived: 0 },
    };
    this._subs = new Map();
    this._globalSubs = [];
  }

  get(key) {
    return key ? this._state[key] : { ...this._state };
  }

  set(updates) {
    const prev = { ...this._state };
    Object.assign(this._state, updates);

    // Notify key-specific subscribers
    for (const key of Object.keys(updates)) {
      (this._subs.get(key) || []).forEach((fn) => fn(this._state[key], prev[key]));
    }

    // Notify global subscribers
    this._globalSubs.forEach((fn) => fn(this._state, updates));
  }

  subscribe(key, fn) {
    if (typeof key === 'function') {
      this._globalSubs.push(key);
      return () => { this._globalSubs = this._globalSubs.filter((f) => f !== key); };
    }
    if (!this._subs.has(key)) this._subs.set(key, []);
    this._subs.get(key).push(fn);
    return () => {
      const list = this._subs.get(key) || [];
      this._subs.set(key, list.filter((f) => f !== fn));
    };
  }
}

window.AppState = AppState;
window.state = new AppState();
