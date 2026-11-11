import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Vibration } from 'react-native';
import { callOwner } from '../api/home';
import { emitEvent, onEvent, socketId } from '../api/socket';
import { createPeer, getMicrophone, playRemote, rtcAvailable, stopRemote } from './rtc';
import { CallOverlay } from './CallOverlay';

export type EndReason = 'no-answer' | 'declined' | 'cancelled' | 'hangup' | 'disconnected' | 'failed';
export type Phase = 'ringing' | 'connecting' | 'active' | 'ended';
export type Call = {
  id: string;
  role: 'caller' | 'callee';
  phase: Phase;
  peerLabel: string;
  registration: string;
  muted: boolean;
  startedAt: number | null;
  endReason: EndReason | null;
};

type Signal = { type: 'offer' | 'answer'; sdp: string } | { type: 'candidate'; candidate: RTCIceCandidateInit };

type Ctx = {
  call: Call | null;
  /** Calls the owner of a vehicle. Throws (with a user-facing message) if the call can't start. */
  startCall: (vehicleId: string) => Promise<void>;
  accept: () => Promise<void>;
  decline: () => void;
  hangup: () => void;
  toggleMute: () => void;
};

const CallContext = createContext<Ctx | null>(null);
export const useCall = () => {
  const c = useContext(CallContext);
  if (!c) throw new Error('useCall outside CallProvider');
  return c;
};

export const CALL_NEEDS_BUILD = 'Calling needs the Carping app build. It is not available in Expo Go.';

/**
 * Owns the in-app WebRTC call: rings, the peer connection, the microphone and the call screen.
 * Signalling (offer/answer/ICE) travels over the existing socket.io connection; the server only relays it.
 * The caller makes the offer once the owner accepts; ICE candidates that arrive early are queued.
 */
export function CallProvider({ children }: { children: React.ReactNode }) {
  const [call, setCall] = useState<Call | null>(null);
  const callRef = useRef<Call | null>(null);
  const iceRef = useRef<RTCIceServer[]>([]);
  const pc = useRef<RTCPeerConnection | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const pending = useRef<RTCIceCandidateInit[]>([]);
  const dismiss = useRef<ReturnType<typeof setTimeout> | null>(null);

  const update = useCallback((next: Call | null | ((c: Call | null) => Call | null)) => {
    setCall((prev) => {
      const v = typeof next === 'function' ? next(prev) : next;
      callRef.current = v;
      return v;
    });
  }, []);

  const teardown = useCallback(() => {
    Vibration.cancel();
    pc.current?.close();
    pc.current = null;
    mic.current?.getTracks().forEach((t) => t.stop());
    mic.current = null;
    pending.current = [];
    stopRemote();
  }, []);

  const finish = useCallback((reason: EndReason) => {
    teardown();
    update((c) => (c ? { ...c, phase: 'ended', endReason: reason } : c));
    if (dismiss.current) clearTimeout(dismiss.current);
    dismiss.current = setTimeout(() => update(null), 2200);
  }, [teardown, update]);

  const send = (data: Signal) => {
    const c = callRef.current;
    if (c) emitEvent('call:signal', { callId: c.id, data });
  };

  /** Builds the peer connection with our microphone attached. */
  const openPeer = useCallback(async () => {
    const stream = mic.current ?? (await getMicrophone());
    mic.current = stream;
    const peer = createPeer(iceRef.current);
    stream.getTracks().forEach((t) => peer.addTrack(t, stream));
    peer.onicecandidate = (e) => { if (e.candidate) send({ type: 'candidate', candidate: e.candidate.toJSON() }); };
    peer.ontrack = (e) => { if (e.streams[0]) playRemote(e.streams[0]); };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') update((c) => (c && c.phase !== 'active' ? { ...c, phase: 'active', startedAt: Date.now() } : c));
      if (peer.connectionState === 'failed') {
        const c = callRef.current;
        if (c) emitEvent('call:hangup', { callId: c.id });
        finish('failed');
      }
    };
    pc.current = peer;
    return peer;
  }, [finish, update]);

  const flushCandidates = async () => {
    const peer = pc.current;
    if (!peer) return;
    for (const c of pending.current.splice(0)) await peer.addIceCandidate(c).catch(() => {});
  };

  // Realtime events from the server.
  useEffect(() => {
    const offs = [
      onEvent<{ callId: string; registration: string; callerLabel: string; iceServers: RTCIceServer[] }>('call:incoming', (e) => {
        if (callRef.current && callRef.current.phase !== 'ended') return; // server already prevents this; be safe
        if (dismiss.current) clearTimeout(dismiss.current);
        iceRef.current = e.iceServers;
        update({ id: e.callId, role: 'callee', phase: 'ringing', peerLabel: e.callerLabel, registration: e.registration, muted: false, startedAt: null, endReason: null });
        Vibration.vibrate(Platform.OS === 'android' ? [0, 800, 1200] : [0, 1000], true);
      }),
      onEvent<{ callId: string; acceptedBy: string }>('call:accepted', async (e) => {
        const c = callRef.current;
        if (!c || c.id !== e.callId) return;
        if (c.role === 'callee') {
          // Picked up on another of the owner's devices: this one just stops ringing.
          if (e.acceptedBy !== socketId()) { teardown(); update(null); }
          return;
        }
        update({ ...c, phase: 'connecting' });
        try {
          const peer = await openPeer();
          const offer = await peer.createOffer({});
          await peer.setLocalDescription(offer);
          send({ type: 'offer', sdp: offer.sdp ?? '' });
        } catch {
          emitEvent('call:hangup', { callId: c.id });
          finish('failed');
        }
      }),
      onEvent<{ callId: string; data: Signal }>('call:signal', async ({ callId, data }) => {
        const c = callRef.current;
        const peer = pc.current;
        if (!c || c.id !== callId || !peer) return;
        try {
          if (data.type === 'offer') {
            await peer.setRemoteDescription({ type: 'offer', sdp: data.sdp });
            await flushCandidates();
            const answer = await peer.createAnswer();
            await peer.setLocalDescription(answer);
            send({ type: 'answer', sdp: answer.sdp ?? '' });
          } else if (data.type === 'answer') {
            await peer.setRemoteDescription({ type: 'answer', sdp: data.sdp });
            await flushCandidates();
          } else if (data.type === 'candidate') {
            if (peer.remoteDescription) await peer.addIceCandidate(data.candidate).catch(() => {});
            else pending.current.push(data.candidate);
          }
        } catch {
          emitEvent('call:hangup', { callId: c.id });
          finish('failed');
        }
      }),
      onEvent<{ callId: string; reason: EndReason }>('call:ended', (e) => {
        const c = callRef.current;
        if (c && c.id === e.callId && c.phase !== 'ended') finish(e.reason);
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [finish, openPeer, teardown, update]);

  useEffect(() => () => { teardown(); if (dismiss.current) clearTimeout(dismiss.current); }, [teardown]);

  const startCall = useCallback(async (vehicleId: string) => {
    if (!rtcAvailable) throw new Error(CALL_NEEDS_BUILD);
    if (callRef.current && callRef.current.phase !== 'ended') throw new Error("You're already on a call.");
    // Ask for the microphone first, so we never ring the owner and then fail.
    try {
      mic.current = await getMicrophone();
    } catch {
      throw new Error('Carping needs microphone access to call. Please allow it in Settings.');
    }
    try {
      const r = await callOwner(vehicleId);
      iceRef.current = r.iceServers;
      if (dismiss.current) clearTimeout(dismiss.current);
      update({ id: r.callId, role: 'caller', phase: 'ringing', peerLabel: r.ownerLabel, registration: r.registration, muted: false, startedAt: null, endReason: null });
    } catch (e) {
      teardown();
      throw e;
    }
  }, [teardown, update]);

  const accept = useCallback(async () => {
    const c = callRef.current;
    if (!c || c.role !== 'callee' || c.phase !== 'ringing') return;
    Vibration.cancel();
    if (!rtcAvailable) { emitEvent('call:decline', { callId: c.id }); finish('failed'); return; }
    update({ ...c, phase: 'connecting' });
    try {
      await openPeer(); // mic + peer ready before the caller's offer arrives
      emitEvent('call:accept', { callId: c.id });
    } catch {
      emitEvent('call:decline', { callId: c.id });
      finish('failed');
    }
  }, [finish, openPeer, update]);

  const decline = useCallback(() => {
    const c = callRef.current;
    if (!c) return;
    emitEvent('call:decline', { callId: c.id });
    finish('declined');
  }, [finish]);

  const hangup = useCallback(() => {
    const c = callRef.current;
    if (!c) return;
    if (c.phase === 'ended') { update(null); return; }
    emitEvent('call:hangup', { callId: c.id });
    finish(c.phase === 'ringing' && c.role === 'caller' ? 'cancelled' : 'hangup');
  }, [finish, update]);

  const toggleMute = useCallback(() => {
    update((c) => {
      if (!c) return c;
      const muted = !c.muted;
      mic.current?.getAudioTracks().forEach((t) => { t.enabled = !muted; });
      return { ...c, muted };
    });
  }, [update]);

  const value = useMemo(() => ({ call, startCall, accept, decline, hangup, toggleMute }), [call, startCall, accept, decline, hangup, toggleMute]);
  return (
    <CallContext.Provider value={value}>
      {children}
      <CallOverlay call={call} onAccept={accept} onDecline={decline} onHangup={hangup} onToggleMute={toggleMute} />
    </CallContext.Provider>
  );
}
