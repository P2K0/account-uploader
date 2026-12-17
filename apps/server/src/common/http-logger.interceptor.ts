import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { AppLoggerService } from './logger.service.js';
import { redactSensitiveText } from './redact.js';

@Injectable()
export class HttpLoggerInterceptor implements NestInterceptor {
  constructor(private readonly logger: AppLoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const method = req?.method || 'GET';
    const path = redactSensitiveText(req?.originalUrl || req?.url || '');
    const startAt = Date.now();

    return next.handle().pipe(
      tap(() => {
        const elapsedMs = Date.now() - startAt;
        const statusCode = res?.statusCode || 200;
        // 写操作记录审计日志
        if (method !== 'GET' && method !== 'HEAD') {
          this.logger.audit({
            method,
            path,
            statusCode,
            elapsedMs,
            ok: statusCode < 400,
          });
        }
        this.logger.debug(`${method} ${path} -> ${statusCode} (${elapsedMs}ms)`, 'HTTP');
      }),
    );
  }
}
