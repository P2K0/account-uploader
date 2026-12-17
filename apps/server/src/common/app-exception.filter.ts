import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AppLoggerService } from './logger.service.js';
import { redactSensitiveText, sanitizeJsonFields } from './redact.js';

export class UpstreamError extends Error {
  status: number;
  upstreamBody: unknown;

  constructor(message: string, status = 500, upstreamBody: unknown = null) {
    super(message);
    this.name = 'UpstreamError';
    this.status = status;
    this.upstreamBody = upstreamBody;
  }
}

@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const route = redactSensitiveText(`${req?.method || 'HTTP'} ${req?.originalUrl || req?.url || ''}`.trim());

    if (exception instanceof UpstreamError) {
      const status =
        exception.status >= 400 && exception.status < 600
          ? exception.status
          : HttpStatus.INTERNAL_SERVER_ERROR;
      const msg = redactSensitiveText(exception.message || '上游服务错误');
      this.logger.warn(`${route} -> ${status} UpstreamError: ${msg}`, 'Exception');
      this.logger.audit({
        method: req?.method || 'HTTP',
        path: redactSensitiveText(req?.originalUrl || req?.url || ''),
        action: '上游接口异常',
        statusCode: status,
        ok: false,
        errorMessage: msg,
      });
      res.status(status).json({
        ok: false,
        error: msg,
        details: exception.upstreamBody ? sanitizeJsonFields(exception.upstreamBody) : undefined,
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();
      const msg =
        typeof rawResponse === 'string'
          ? redactSensitiveText(rawResponse)
          : redactSensitiveText((rawResponse as Record<string, unknown>)?.message || exception.message);
      this.logger.warn(`${route} -> ${status} HttpException: ${msg}`, 'Exception');
      res.status(status).json({
        ok: false,
        error: msg || '请求处理失败',
      });
      return;
    }

    const err = exception as Error;
    const msg = redactSensitiveText(err?.message || '服务端错误');
    this.logger.error(`${route} -> 500 ${msg}`, err?.stack, 'Exception');
    this.logger.audit({
      method: req?.method || 'HTTP',
      path: redactSensitiveText(req?.originalUrl || req?.url || ''),
      action: '系统异常报错',
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      ok: false,
      errorMessage: msg,
    });
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      ok: false,
      error: msg,
    });
  }
}
