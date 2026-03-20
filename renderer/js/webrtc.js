'use strict';

/**
 * WebRTCService
 * Handles peer connection lifecycle, ICE negotiation, and media streams.
 */
class WebRTCService {
  constructor(signaling, sessionId) {
    this.signaling = signaling;
    this.sessionId = sessionId;
    this.pc = null;
    this.localStream = null;
    this._onTrack = null;
    this._onStateChange = null;
    this._onStats = null;
    this._statsInterval = null;
    this._iceBuffer = [];
  }

  // ── Initialize peer connection ──────────────────────────────────────────────

  init(iceServers = []) {
    const config = {
      iceServers: iceServers.length ? iceServers : [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
      iceCandidatePoolSize: 10,
    };

    this.pc = new RTCPeerConnection(config);

    this.pc.onicecandidate = ({ candidate }) => {
      if (candidate) {
        this.signaling.send('ICE_CANDIDATE', { sessionId: this.sessionId, candidate });
      }
    };

    this.pc.oniceconnectionstatechange = () => {
      this._onStateChange?.({ type: 'ice', state: this.pc.iceConnectionState });
    };

    this.pc.onconnectionstatechange = () => {
      this._onStateChange?.({ type: 'connection', state: this.pc.connectionState });
      if (this.pc.connectionState === 'connected') {
        this._startStats();
      }
      if (['disconnected', 'failed', 'closed'].includes(this.pc.connectionState)) {
        this._stopStats();
      }
    };

    this.pc.ontrack = (event) => {
      this._onTrack?.(event);
    };

    // Data channel for input events (client → host)
    this.pc.ondatachannel = (event) => {
      this._setupDataChannel(event.channel);
    };
  }

  // ── Host: capture screen and create offer ──────────────────────────────────

  async startHostStream(sourceId) {
    // Get screen stream using desktopCapturer source ID
    const constraints = {
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: sourceId,
          maxWidth: 1920,
          maxHeight: 1080,
          maxFrameRate: 30,
        },
      },
    };

    this.localStream = await navigator.mediaDevices.getUserMedia(constraints);

    this.localStream.getTracks().forEach((track) => {
      this.pc.addTrack(track, this.localStream);
    });

    // Create input data channel
    this.inputChannel = this.pc.createDataChannel('input', {
      ordered: false,
      maxRetransmits: 0, // UDP-like for low latency
    });
    this._setupDataChannel(this.inputChannel);

    // Create offer
    const offer = await this.pc.createOffer({ offerToReceiveVideo: false });
    await this.pc.setLocalDescription(offer);

    this.signaling.send('SDP_OFFER', { sessionId: this.sessionId, sdp: offer });

    return this.localStream;
  }

  // ── Client: create answer ──────────────────────────────────────────────────

  async handleOffer(sdp) {
    await this.pc.setRemoteDescription(new RTCSessionDescription(sdp));
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    this.signaling.send('SDP_ANSWER', { sessionId: this.sessionId, sdp: answer });

    // Flush buffered ICE candidates
    for (const c of this._iceBuffer) {
      await this.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
    }
    this._iceBuffer = [];
  }

  async handleAnswer(sdp) {
    await this.pc.setRemoteDescription(new RTCSessionDescription(sdp));

    for (const c of this._iceBuffer) {
      await this.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
    }
    this._iceBuffer = [];
  }

  async addIceCandidate(candidate) {
    if (this.pc?.remoteDescription) {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
    } else {
      this._iceBuffer.push(candidate);
    }
  }

  // ── Data channel (input events) ───────────────────────────────────────────

  _setupDataChannel(channel) {
    this.inputChannel = channel;
    channel.onmessage = (ev) => {
      try {
        const event = JSON.parse(ev.data);
        this._handleInputEvent(event);
      } catch (_) {}
    };
    channel.onerror = (e) => console.warn('[WebRTC] datachannel error', e);
  }

  sendInput(event) {
    if (this.inputChannel?.readyState === 'open') {
      this.inputChannel.send(JSON.stringify(event));
    }
  }

  _handleInputEvent(event) {
    // Dispatch to main process for execution
    if (window.electronAPI) {
      switch (event.type) {
        case 'mousemove': window.electronAPI.sendMouseMove(event); break;
        case 'mouseclick': window.electronAPI.sendMouseClick(event); break;
        case 'keypress': window.electronAPI.sendKeyPress(event); break;
        case 'scroll': window.electronAPI.sendScroll(event); break;
      }
    }
  }

  // ── Stats collection ──────────────────────────────────────────────────────

  _startStats() {
    this._statsInterval = setInterval(async () => {
      if (!this.pc) return;
      try {
        const stats = await this.pc.getStats();
        let rtt = null, bytesSent = 0, bytesReceived = 0, framesPerSecond = null;

        stats.forEach((report) => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded') {
            rtt = report.currentRoundTripTime ? Math.round(report.currentRoundTripTime * 1000) : null;
            bytesSent = report.bytesSent || 0;
            bytesReceived = report.bytesReceived || 0;
          }
          if (report.type === 'inbound-rtp' && report.kind === 'video') {
            framesPerSecond = report.framesPerSecond || null;
          }
        });

        this._onStats?.({ rtt, bytesSent, bytesReceived, framesPerSecond });

        if (this.signaling.connected && this.sessionId) {
          this.signaling.send('SESSION_STATS', {
            sessionId: this.sessionId,
            stats: { latencyMs: rtt, bytesSent, bytesReceived },
          });
        }
      } catch (_) {}
    }, 3000);
  }

  _stopStats() {
    clearInterval(this._statsInterval);
  }

  // ── Callbacks ─────────────────────────────────────────────────────────────

  onTrack(fn) { this._onTrack = fn; return this; }
  onStateChange(fn) { this._onStateChange = fn; return this; }
  onStats(fn) { this._onStats = fn; return this; }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  destroy() {
    this._stopStats();
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.pc?.close();
    this.pc = null;
    this.localStream = null;
  }
}

window.WebRTCService = WebRTCService;
