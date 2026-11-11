/**
 * WebRTC for the phone apps. react-native-webrtc is a native module: it exists in Carping development/production
 * builds but not in Expo Go, where importing it throws. We load it lazily so the rest of the app still runs in
 * Expo Go and calling just reports that it needs the Carping build.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
type RTC = typeof import('react-native-webrtc');

let rtc: RTC | null = null;
try {
  rtc = require('react-native-webrtc') as RTC;
} catch {
  rtc = null;
}

export const rtcAvailable = rtc !== null;

export function createPeer(iceServers: RTCIceServer[]) {
  return new rtc!.RTCPeerConnection({ iceServers }) as unknown as RTCPeerConnection;
}

export async function getMicrophone() {
  return (await rtc!.mediaDevices.getUserMedia({ audio: true, video: false })) as unknown as MediaStream;
}

/** Native WebRTC plays the remote audio track by itself. */
export function playRemote(_stream: MediaStream) {}
export function stopRemote() {}
