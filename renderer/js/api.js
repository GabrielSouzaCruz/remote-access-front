'use strict';

class ApiClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl || 'http://localhost:3000';
  }

  async _request(method, path, body, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(data.message || 'API error'), { code: data.error, status: res.status });
    return data;
  }

  get(path, token) { return this._request('GET', path, null, token); }
  post(path, body, token) { return this._request('POST', path, body, token); }

  async register(options = {}) {
    return this.post('/auth/register', options);
  }

  async authenticate(deviceId, password) {
    return this.post('/auth/authenticate', { deviceId, password });
  }

  async getIceServers(token) {
    return this.get('/auth/ice-servers', token);
  }

  async health() {
    return this.get('/health');
  }
}

window.ApiClient = ApiClient;
window.api = new ApiClient();
