'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // ── Window controls ────────────────────────────────────────────────────────
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close:    () => ipcRenderer.send('window:close'),
  showMain: () => ipcRenderer.send('window:show-main'),

  // ── Screen capture ─────────────────────────────────────────────────────────
  getScreenSources: () => ipcRenderer.invoke('screen:get-sources'),
  checkScreenPermission: () => ipcRenderer.invoke('system:check-screen-permission'),

  // ── Config ─────────────────────────────────────────────────────────────────
  configGet: (key) => ipcRenderer.invoke('config:get', key),
  configSet: (key, value) => ipcRenderer.invoke('config:set', key, value),

  // ── Session window ─────────────────────────────────────────────────────────
  openSessionWindow: (sessionId) => ipcRenderer.invoke('session:open-window', sessionId),

  // ── Input events (sent from client session to host) ────────────────────────
  sendMouseMove:  (data) => ipcRenderer.send('input:mouse-move', data),
  sendMouseClick: (data) => ipcRenderer.send('input:mouse-click', data),
  sendKeyPress:   (data) => ipcRenderer.send('input:key-press', data),
  sendScroll:     (data) => ipcRenderer.send('input:scroll', data),

  // ── System info ────────────────────────────────────────────────────────────
  getSystemInfo: () => ipcRenderer.invoke('system:info'),

  // ── IPC listeners (renderer can subscribe to main events) ─────────────────
  on: (channel, callback) => {
    const allowed = ['session:incoming', 'session:accepted', 'session:ended', 'host:status'];
    if (allowed.includes(channel)) {
      ipcRenderer.on(channel, (_, ...args) => callback(...args));
    }
  },
  off: (channel) => ipcRenderer.removeAllListeners(channel),
});
