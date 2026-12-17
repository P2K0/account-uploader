export type TimeRangePresetKey =
  | '1h'
  | '6h'
  | '7d'
  | '30d'
  | 'last_month'
  | 'this_month'
  | 'today'
  | 'yesterday';

export interface TimeRangeFilterValue {
  /** 预设时间窗口标识；手动选择日期范围时为 'custom' */
  window: string;
  /** 自定义日期范围起始日期（YYYY-MM-DD） */
  start_date?: string;
  /** 自定义日期范围结束日期（YYYY-MM-DD） */
  end_date?: string;
  /** 界面展示的中文标签 */
  label?: string;
}

interface PresetMeta {
  label: string;
  getRange: () => [Date, Date];
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

/** 统一本地日期格式化为 YYYY-MM-DD */
export function formatDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const TIME_RANGE_PRESET_META: Record<TimeRangePresetKey, PresetMeta> = {
  '1h': {
    label: '近 1 小时',
    getRange: () => {
      const end = new Date();
      return [new Date(end.getTime() - 3600 * 1000), end];
    },
  },
  '6h': {
    label: '近 6 小时',
    getRange: () => {
      const end = new Date();
      return [new Date(end.getTime() - 6 * 3600 * 1000), end];
    },
  },
  today: {
    label: '今天',
    getRange: () => {
      const now = new Date();
      return [startOfDay(now), endOfDay(now)];
    },
  },
  yesterday: {
    label: '昨天',
    getRange: () => {
      const d = new Date();
      d.setDate(d.getDate() - 1);
      return [startOfDay(d), endOfDay(d)];
    },
  },
  '7d': {
    label: '最近 7 天',
    getRange: () => {
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - 6);
      return [startOfDay(start), endOfDay(end)];
    },
  },
  '30d': {
    label: '最近 30 天',
    getRange: () => {
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - 29);
      return [startOfDay(start), endOfDay(end)];
    },
  },
  this_month: {
    label: '本月',
    getRange: () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return [startOfDay(start), endOfDay(now)];
    },
  },
  last_month: {
    label: '上月',
    getRange: () => {
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      return [startOfDay(start), endOfDay(end)];
    },
  },
};

export function createPresetTimeRange(preset: TimeRangePresetKey = 'today'): TimeRangeFilterValue {
  return {
    window: preset,
    label: TIME_RANGE_PRESET_META[preset].label,
  };
}

/** 根据时间筛选值构造后端查询参数（预设传 window，自定义传 start_date / end_date） */
export function buildTimeRangeParams(filter: TimeRangeFilterValue): {
  end_date?: string;
  start_date?: string;
  window?: string;
} {
  if (filter.window === 'custom' && filter.start_date && filter.end_date) {
    return {
      start_date: filter.start_date,
      end_date: filter.end_date,
    };
  }
  return {
    window: filter.window || 'today',
  };
}

export function resolveTimeRangeLabel(filter: TimeRangeFilterValue): string {
  if (filter.label) return filter.label;
  if (filter.window === 'custom' && filter.start_date && filter.end_date) {
    return `${filter.start_date} ~ ${filter.end_date}`;
  }
  const meta = TIME_RANGE_PRESET_META[filter.window as TimeRangePresetKey];
  return meta ? meta.label : '今天';
}
