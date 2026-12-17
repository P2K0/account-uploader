import { Body, Controller, Delete, Get, Param, Post, Put, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { UpstreamService } from './upstream.service.js';

@Controller('api/vendors')
export class VendorsController {
  constructor(private readonly upstream: UpstreamService) {}

  @Get()
  async listVendors(@Query() query: Record<string, string>) {
    const data = await this.upstream.listVendors({
      page: query.page || 1,
      limit: query.limit || 20,
      q: query.q || '',
      team_id: query.team_id || '',
      window: query.window ? String(query.window) : '',
      start_date: query.start_date ? String(query.start_date) : '',
      end_date: query.end_date ? String(query.end_date) : '',
      provider: query.provider ? String(query.provider) : '',
      include_usage: query.include_usage ?? '1',
    });
    return { ok: true, data };
  }

  @Post()
  async createVendor(@Body() body: Record<string, unknown>) {
    const data = await this.upstream.createVendor(body);
    return { ok: true, data };
  }

  @Post('batch-rate')
  async batchUpdateRate(
    @Body() body: { items?: Array<Record<string, unknown>>; settlement_rate?: string | number },
  ) {
    const data = await this.upstream.batchUpdateVendorRate(body);
    return { ok: true, data };
  }

  // 静态导出路径置于 :id 动态路由之前
  @Get('export-summary')
  async exportSummary(@Query() query: Record<string, string>, @Res() res: Response) {
    const { filename, content } = await this.upstream.exportVendorCsv('summary', {
      window: query.window ? String(query.window) : '',
      start_date: query.start_date ? String(query.start_date) : '',
      end_date: query.end_date ? String(query.end_date) : '',
      provider: query.provider ? String(query.provider) : '',
      team_id: query.team_id ? String(query.team_id) : '',
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  }

  @Get('export-account-daily')
  async exportAccountDaily(@Query() query: Record<string, string>, @Res() res: Response) {
    const { filename, content } = await this.upstream.exportVendorCsv('account-daily', {
      window: query.window ? String(query.window) : '',
      start_date: query.start_date ? String(query.start_date) : '',
      end_date: query.end_date ? String(query.end_date) : '',
      provider: query.provider ? String(query.provider) : '',
      team_id: query.team_id ? String(query.team_id) : '',
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  }

  @Put(':id')
  async updateVendor(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    const data = await this.upstream.updateVendor(id, body);
    return { ok: true, data };
  }

  @Delete(':id')
  async deleteVendor(@Param('id') id: string, @Body() body: { revision?: number }) {
    const data = await this.upstream.deleteVendor(id, body);
    return { ok: true, data };
  }
}
