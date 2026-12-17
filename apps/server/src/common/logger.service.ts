import { Injectable, LoggerService } from '@nestjs/common';
import { appendFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { redactSensitiveText } from './redact.js';
import { repoRoot } from '../env.js';

export type LogLevel = 'DEBUG' | 'ERROR' | 'LOG' | 'WARN';

@Injectable()
export class AppLoggerService implements LoggerService {
  private logDir: string;
  private readonly retentionDays: number;
  private readonly debugEnabled: boolean;
  private lastCleanupDate = '';

  constructor() {
    const stateDir = process.env.STATE_DIR || join(repoRoot, 'state');
    this.logDir = process.env.LOG_DIR || join(stateDir, 'logs');
    const rawRetention = process.env.LOG_RETENTION_DAYS;
    const parsedRetention =
      rawRetention === undefined || rawRetention === '' ? 14 : Number(rawRetention);
    this.retentionDays = Number.isFinite(parsedRetention) ? Math.max(0, Math.floor(parsedRetention)) : 14;
    this.debugEnabled = process.env.LOG_LEVEL === 'debug';
    this.ensureDir();
  }

  getLogDir(): string {
    return this.logDir;
  }

  setLogDir(dir: string) {
    this.logDir = dir;
    this.lastCleanupDate = '';
    this.ensureDir();
  }

  private ensureDir() {
    if (!existsSync(this.logDir)) {
      mkdirSync(this.logDir, { recursive: true });
    }
  }

  private formatTimestamp(date = new Date()): { dateStr: string; full: string } {
    const pad = (n: number, len = 2) => String(n).padStart(len, '0');
    const y = date.getFullYear();
    const m = pad(date.getMonth() + 1);
    const d = pad(date.getDate());
    const hh = pad(date.getHours());
    const mm = pad(date.getMinutes());
    const ss = pad(date.getSeconds());
    const ms = pad(date.getMilliseconds(), 3);
    return {
      dateStr: `${y}-${m}-${d}`,
      full: `${y}-${m}-${d} ${hh}:${mm}:${ss}.${ms}`,
    };
  }

  /**
   * 按天最多执行一次过期日志清理，删除早于 retentionDays 天的日志文件
   */
  cleanupExpiredLogs(todayStr: string) {
    if (this.lastCleanupDate === todayStr) return;
    this.lastCleanupDate = todayStr;
    if (this.retentionDays <= 0 || !existsSync(this.logDir)) return;

    const [ty, tm, td] = todayStr.split('-').map(Number);
    const todayStartMs =
      Number.isFinite(ty) && Number.isFinite(tm) && Number.isFinite(td)
        ? new Date(ty, tm - 1, td).getTime()
        : Date.now();
    const cutoffMs = todayStartMs - this.retentionDays * 24 * 3600 * 1000;
    const logFileRe = /^(?:app|error|audit)-(\d{4}-\d{2}-\d{2})\.log$/;

    let entries: string[];
    try {
      entries = readdirSync(this.logDir);
    } catch {
      return;
    }
    for (const name of entries) {
      const match = name.match(logFileRe);
      if (!match) continue;
      const [fy, fm, fd] = match[1].split('-').map(Number);
      if (!Number.isFinite(fy) || !Number.isFinite(fm) || !Number.isFinite(fd)) continue;
      const fileDateMs = new Date(fy, fm - 1, fd).getTime();
      if (fileDateMs < cutoffMs) {
        try {
          unlinkSync(join(this.logDir, name));
        } catch {
          // 忽略单个过期日志文件清理异常
        }
      }
    }
  }

  private write(level: LogLevel, message: unknown, context = 'App', trace?: string) {
    if (level === 'DEBUG' && !this.debugEnabled) return;

    const { dateStr, full } = this.formatTimestamp();
    const rawText =
      typeof message === 'string'
        ? message
        : message instanceof Error
          ? message.message
          : JSON.stringify(message);
    const text = redactSensitiveText(rawText);
    const safeTrace = trace ? redactSensitiveText(trace) : '';
    const line = `[${full}] [${level.padEnd(5)}] [${context}] ${text}${safeTrace ? `\n${safeTrace}` : ''}`;

    if (level === 'ERROR') {
      console.error(line);
    } else if (level === 'WARN') {
      console.warn(line);
    } else {
      console.log(line);
    }

    try {
      this.ensureDir();
      this.cleanupExpiredLogs(dateStr);
      appendFileSync(join(this.logDir, `app-${dateStr}.log`), `${line}\n`, 'utf8');
      if (level === 'ERROR') {
        appendFileSync(join(this.logDir, `error-${dateStr}.log`), `${line}\n`, 'utf8');
      }
    } catch {
      // 文件写入失败时保留控制台输出
    }
  }

  log(message: unknown, context?: string) {
    this.write('LOG', message, context || 'App');
  }

  warn(message: unknown, context?: string) {
    this.write('WARN', message, context || 'App');
  }

  error(message: unknown, trace?: string, context?: string) {
    this.write('ERROR', message, context || 'App', trace);
  }

  debug(message: unknown, context?: string) {
    this.write('DEBUG', message, context || 'App');
  }

  /**
   * 写入按天切割的操作审计日志（audit-YYYY-MM-DD.log）
   */
  audit(entry: Record<string, unknown>) {
    const { dateStr, full } = this.formatTimestamp();
    const line = `[${full}] ${redactSensitiveText(JSON.stringify(entry))}`;
    try {
      this.ensureDir();
      this.cleanupExpiredLogs(dateStr);
      appendFileSync(join(this.logDir, `audit-${dateStr}.log`), `${line}\n`, 'utf8');
    } catch {
      // 忽略审计文件写入异常
    }
  }
}
