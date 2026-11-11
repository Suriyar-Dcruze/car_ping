/** Browser WebRTC (used by the web build): the APIs are built in; remote audio needs an <audio> element. */
export const rtcAvailable = typeof window !== 'undefined' && typeof window.RTCPeerConnection === 'function';

export const createPeer = (iceServers: RTCIceServer[]) => new RTCPeerConnection({ iceServers });

export const getMicrophone = () => navigator.mediaDevices.getUserMedia({ audio: true, video: false });

let audio: HTMLAudioElement | null = null;

export function playRemote(stream: MediaStream) {
  if (!audio) audio = new Audio();
  audio.autoplay = true;
  audio.srcObject = stream;
  void audio.play().catch(() => {});
}

export function stopRemote() {
  if (audio) { audio.srcObject = null; audio = null; }
}
