import { Controller, Get, Query } from '@nestjs/common';
import { UpstreamService } from './upstream.service.js';

@Controller('api')
export class UsageController {
  constructor(private readonly upstream: UpstreamService) {}

  @Get('usage/overview')
  async getUsageOverview(@Query() query: Record<string, string>) {
    const data = await this.upstream.getUsageOverview({
      window: query.window ? String(query.window) : '',
      provider: query.provider ? String(query.provider) : '',
      vendor_id: query.vendor_id ? String(query.vendor_id) : '',
      start_date: query.start_date ? String(query.start_date) : '',
      end_date: query.end_date ? String(query.end_date) : '',
    });
    return { ok: true, data };
  }

  @Get('usage/requests')
  async listUsageRequests(@Query() query: Record<string, string>) {
    const data = await this.upstream.listUsageRequests({
      window: query.window ? String(query.window) : '',
      provider: query.provider ? String(query.provider) : '',
      vendor_id: query.vendor_id ? String(query.vendor_id) : '',
      start_date: query.start_date ? String(query.start_date) : '',
      end_date: query.end_date ? String(query.end_date) : '',
      page: query.page || 1,
      limit: query.limit || 25,
    });
    return { ok: true, data };
  }
}
