import { api, uploadImage } from './client';

export type Profile = {
  id: string; name: string | null; email: string | null; mobile: string | null;
  pincode: string | null; state: string | null; city: string | null; address: string | null;
  avatarUrl: string | null;
};
export type ProfileUpdate = Partial<Pick<Profile, 'name' | 'pincode' | 'state' | 'city' | 'address'>>;
export type Vehicle = { id: string; registrationNumber: string; make: string | null; model: string | null; imageUrl?: string | null; ownerName?: string | null };
export type Banner = { id: string; title: string; subtitle: string | null; icon: string; imageUrl: string | null; bgColor: string };
export type CallLimit = { used: number; limit: number };
export type ETag = { code: string; status: string; vehicle: string | null; assignedAt: string | null };

const get = <T,>(path: string) => api<T>(path, { method: 'GET', auth: true });

export const getProfile = () => get<Profile>('/api/user/profile');
export const getBanners = () => get<{ banners: Banner[] }>('/api/home/banners').then((r) => r.banners);
export const getCallLimit = () => get<CallLimit>('/api/calls/limit');
export const getETag = () => get<{ etag: ETag | null }>('/api/etag').then((r) => r.etag);
export const getMyVehicles = () => get<{ vehicles: Vehicle[] }>('/api/vehicles/my').then((r) => r.vehicles);
export const searchVehicle = (vehicleNumber: string) =>
  get<{ vehicle: Vehicle }>(`/api/vehicles/search?vehicleNumber=${encodeURIComponent(vehicleNumber)}`).then((r) => r.vehicle);
export const removeVehicle = (id: string) => api(`/api/vehicles/${encodeURIComponent(id)}`, { method: 'DELETE', auth: true });
export const addVehicle = (body: { registrationNumber: string; make?: string; model?: string }) =>
  api<{ vehicle: Vehicle }>('/api/vehicles', { body, auth: true }).then((r) => r.vehicle);
export const updateProfile = (body: ProfileUpdate) => api<Profile>('/api/user/profile', { method: 'PATCH', body, auth: true });
export const uploadAvatar = (uri: string) => uploadImage('/api/user/avatar', uri) as Promise<{ avatarUrl: string }>;
export const removeAvatar = () => api<{ avatarUrl: null }>('/api/user/avatar', { method: 'DELETE', auth: true });
export const activateEtag = (code: string, vehicleId: string) =>
  api<{ etag: ETag }>('/api/etag/activate', { body: { code, vehicleId }, auth: true }).then((r) => r.etag);
export const lookupEtag = (code: string) =>
  get<{ vehicle: Vehicle }>(`/api/etag/lookup?code=${encodeURIComponent(code)}`).then((r) => r.vehicle);
export type VehicleETags = { vehicle: Vehicle; etags: { code: string; status: string; assignedAt: string | null }[] };
export const getETagsByVehicle = () => get<{ vehicles: VehicleETags[] }>('/api/etag/by-vehicle').then((r) => r.vehicles);
export type CallLog = { id: string; caller: string | null; direction: 'incoming' | 'outgoing'; status: 'answered' | 'missed'; vehicle: string | null; at: string };
/** Starts an in-app (WebRTC) call to a vehicle's owner: their app rings; no phone numbers are used or shared. */
export type CallStart = { callId: string; ownerLabel: string; registration: string; iceServers: RTCIceServer[]; used: number; limit: number; ringSeconds: number };
export const callOwner = (vehicleId: string) => api<CallStart>('/api/calls/connect', { body: { vehicleId }, auth: true });
export const getCalls = (filter: 'all' | 'missed') => get<{ calls: CallLog[] }>(`/api/calls?filter=${filter}`).then((r) => r.calls);
export type NotificationItem = { id: string; kind: 'alert' | 'notification'; title: string; body: string | null; at: string; read: boolean };
export type NotificationCounts = { alert: number; notification: number; total: number };
export const getNotifications = (kind: 'alert' | 'notification') =>
  get<{ items: NotificationItem[] }>(`/api/notifications?kind=${kind}`).then((r) => r.items);
export const getNotificationCounts = () => get<NotificationCounts>('/api/notifications/unread');
export const markAllNotificationsRead = () => api('/api/notifications/read', { body: {}, auth: true });
export const markNotificationRead = (id: string) => api(`/api/notifications/${encodeURIComponent(id)}/read`, { body: {}, auth: true });
