/**
 * WebRTC P2P connection wrapper.
 * Supports manual SDP copy-paste signaling (zero infrastructure).
 * Host creates an offer, guest creates an answer.
 *
 * @author Tomi-Tom
 */

import type { NetMessage } from './protocol';
import { encodeMessage, decodeMessage } from './protocol';

export type ConnectionState = 'new' | 'connecting' | 'connected' | 'disconnected' | 'failed';

export interface PeerEvents {
  onMessage: (msg: NetMessage, peerId: string) => void;
  onStateChange: (state: ConnectionState, peerId: string) => void;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

// Token-bucket rate limiter applied to incoming messages per peer. Caps how
// many messages a peer can dump on us per second; spillover is dropped with a
// warn. Tuned to ~50/sec which is well above legitimate input (20Hz) and
// chat traffic combined.
const RATE_LIMIT_TOKENS_PER_SEC = 50;
const RATE_LIMIT_BURST = 100;

interface RateBucket {
  tokens: number;
  lastRefillMs: number;
}

function takeToken(bucket: RateBucket): boolean {
  const now = performance.now();
  const elapsed = (now - bucket.lastRefillMs) / 1000;
  bucket.tokens = Math.min(RATE_LIMIT_BURST, bucket.tokens + elapsed * RATE_LIMIT_TOKENS_PER_SEC);
  bucket.lastRefillMs = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

/** A single peer connection with a DataChannel. */
export class PeerConnection {
  readonly peerId: string;
  private pc: RTCPeerConnection;
  private dc: RTCDataChannel | null = null;
  private events: PeerEvents;
  private _state: ConnectionState = 'new';
  private iceCandidates: RTCIceCandidate[] = [];
  private iceComplete = false;
  private rateBucket: RateBucket = { tokens: RATE_LIMIT_BURST, lastRefillMs: performance.now() };
  private droppedSinceLastWarn = 0;

  constructor(peerId: string, events: PeerEvents) {
    this.peerId = peerId;
    this.events = events;
    this.pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    this.pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.iceCandidates.push(e.candidate);
      } else {
        this.iceComplete = true;
      }
    };

    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState;
      if (s === 'connected') this.setState('connected');
      else if (s === 'disconnected' || s === 'closed') this.setState('disconnected');
      else if (s === 'failed') this.setState('failed');
    };

    this.pc.ondatachannel = (e) => {
      this.setupDataChannel(e.channel);
    };
  }

  get state(): ConnectionState {
    return this._state;
  }

  private setState(s: ConnectionState): void {
    this._state = s;
    this.events.onStateChange(s, this.peerId);
  }

  private setupDataChannel(dc: RTCDataChannel): void {
    this.dc = dc;
    dc.onopen = () => this.setState('connected');
    dc.onclose = () => this.setState('disconnected');
    dc.onmessage = (e) => {
      if (!takeToken(this.rateBucket)) {
        this.droppedSinceLastWarn++;
        if (this.droppedSinceLastWarn === 1 || this.droppedSinceLastWarn % 100 === 0) {
          console.warn(
            `[peer ${this.peerId}] rate-limited: dropped ${this.droppedSinceLastWarn} msg(s)`,
          );
        }
        return;
      }
      const msg = decodeMessage(e.data as string);
      if (msg) this.events.onMessage(msg, this.peerId);
    };
  }

  /** Host: create an offer (returns SDP string to share with guest). */
  async createOffer(): Promise<string> {
    this.setState('connecting');
    const dc = this.pc.createDataChannel('game', { ordered: true });
    this.setupDataChannel(dc);

    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);

    // Wait for ICE gathering to complete
    await this.waitForIce();

    return JSON.stringify(this.pc.localDescription);
  }

  /** Guest: create an answer from the host's offer (returns SDP answer to share). */
  async createAnswer(offerSdp: string): Promise<string> {
    this.setState('connecting');
    const offer = JSON.parse(offerSdp) as RTCSessionDescriptionInit;
    await this.pc.setRemoteDescription(new RTCSessionDescription(offer));

    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);

    await this.waitForIce();

    return JSON.stringify(this.pc.localDescription);
  }

  /** Host: accept the guest's answer. */
  async acceptAnswer(answerSdp: string): Promise<void> {
    const answer = JSON.parse(answerSdp) as RTCSessionDescriptionInit;
    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  /** Send a message to this peer. Drops silently if the encoded payload
   *  exceeds MAX_MESSAGE_SIZE (encodeMessage already logs). */
  send(msg: NetMessage): void {
    if (!this.dc || this.dc.readyState !== 'open') return;
    const encoded = encodeMessage(msg);
    if (encoded === null) return;
    this.dc.send(encoded);
  }

  /** Close the connection. */
  close(): void {
    this.dc?.close();
    this.pc.close();
    this.setState('disconnected');
  }

  private waitForIce(): Promise<void> {
    if (this.iceComplete) return Promise.resolve();
    return new Promise((resolve) => {
      const orig = this.pc.onicecandidate;
      this.pc.onicecandidate = (e) => {
        if (orig && typeof orig === 'function') (orig as (e: RTCPeerConnectionIceEvent) => void)(e);
        if (!e.candidate) resolve();
      };
    });
  }
}

/**
 * Manages multiple peer connections (host has N guests, guest has 1 host).
 */
export class NetworkManager {
  private peers = new Map<string, PeerConnection>();
  private events: PeerEvents;
  private _isHost = false;

  constructor(events: PeerEvents) {
    this.events = events;
  }

  get isHost(): boolean {
    return this._isHost;
  }

  get connectedPeers(): PeerConnection[] {
    return [...this.peers.values()].filter((p) => p.state === 'connected');
  }

  get allPeers(): PeerConnection[] {
    return [...this.peers.values()];
  }

  /** Host: create an offer for a new guest. */
  async hostCreateOffer(peerId: string): Promise<string> {
    this._isHost = true;
    const peer = new PeerConnection(peerId, this.events);
    this.peers.set(peerId, peer);
    return peer.createOffer();
  }

  /** Host: accept a guest's answer. */
  async hostAcceptAnswer(peerId: string, answerSdp: string): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer) throw new Error(`Unknown peer: ${peerId}`);
    await peer.acceptAnswer(answerSdp);
  }

  /** Guest: connect to host using their offer. */
  async guestConnect(offerSdp: string): Promise<string> {
    this._isHost = false;
    const peer = new PeerConnection('host', this.events);
    this.peers.set('host', peer);
    return peer.createAnswer(offerSdp);
  }

  /** Send a message to a specific peer. */
  sendTo(peerId: string, msg: NetMessage): void {
    this.peers.get(peerId)?.send(msg);
  }

  /** Broadcast a message to all connected peers. */
  broadcast(msg: NetMessage): void {
    for (const peer of this.connectedPeers) {
      peer.send(msg);
    }
  }

  /** Remove a peer. */
  removePeer(peerId: string): void {
    const peer = this.peers.get(peerId);
    if (peer) {
      peer.close();
      this.peers.delete(peerId);
    }
  }

  /** Disconnect all peers. */
  disconnectAll(): void {
    for (const peer of this.peers.values()) peer.close();
    this.peers.clear();
  }
}
