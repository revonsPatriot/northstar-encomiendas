import type {
  AccountActivity,
  AccountProfile,
  CustomerShipment,
} from '../../../shared/types/shipment.types';
import { apiFetch } from './api-client';

export const getAccountProfile = () => apiFetch<AccountProfile>('/auth/me');

export const getAccountActivity = () =>
  apiFetch<AccountActivity>('/auth/me/activity');

export const changePassword = (currentPassword: string, newPassword: string) =>
  apiFetch<{ ok: boolean }>('/auth/password', {
    method: 'PATCH',
    body: JSON.stringify({ currentPassword, newPassword }),
  });

export const updateMyAvatar = (avatarUrl: string | null) =>
  apiFetch<{ id: string; avatarUrl: string | null }>('/auth/me/avatar', {
    method: 'PATCH',
    body: JSON.stringify({ avatarUrl }),
  });

export const getMyShipments = () =>
  apiFetch<CustomerShipment[]>('/customers/me/shipments');
