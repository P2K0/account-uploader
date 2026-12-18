import type { Component } from 'vue';

import type { StatusTone } from '#/api/uploader';

export interface NavItem {
  name: string;
  path: string;
  icon?: Component | string;
  children?: readonly NavItem[];
}
export interface NavGroup {
  title: string;
  items: NavItem[];
}
export interface GatewayEntry {
  key: 'supplyhub' | 'upstream';
  name: string;
  state: 'checking' | 'offline' | 'online' | 'unknown';
  username?: string;
  role?: string;
  lastLoginAt?: null | string;
  error?: string;
}

export interface Choice {
  key: string;
  label: string;
  disabled?: boolean;
  description?: string;
  count?: null | number;
  tone?: StatusTone;
}
export interface Action extends Choice {
  danger?: boolean;
}
export interface Metric extends Choice {
  value: null | number | string;
  detail?: string;
  unit?: string;
  clickable?: boolean;
}
export interface Segment {
  key: string;
  value: number;
  label: string;
  color: 'm1' | 'm2' | 'm3' | 'm4' | 'm5' | 'm6' | 'm7' | StatusTone;
}
export type ParseFilter = 'all' | 'duplicate' | 'invalid' | 'valid';
export interface ParseRow {
  line: number;
  identity: string;
  status: Exclude<ParseFilter, 'all'>;
  reason?: string;
  /** 仅传入上层已脱敏的展示值。 */
  masked: string;
}
export interface TaskResult {
  id: string;
  name: string;
  status: string;
  message?: string;
  durationMs?: number;
}
