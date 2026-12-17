import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { UpstreamService } from './upstream.service.js';

@Controller('api/proxies')
export class ProxiesController {
  constructor(private readonly upstream: UpstreamService) {}

  @Get()
  async listProxies(@Query() query: Record<string, string>) {
    const data = await this.upstream.listProxies({
      q: query.q ? String(query.q) : '',
      protocol: query.protocol ? String(query.protocol) : '',
      status: query.status ? String(query.status) : '',
      grade: query.grade ? String(query.grade) : '',
      sort: query.sort ? String(query.sort) : 'created_at',
      order: query.order ? String(query.order) : 'desc',
      page: query.page || 1,
      limit: query.limit || 25,
    });
    return { ok: true, data };
  }

  @Post('inspect')
  async inspectProxies(@Body() body: Record<string, unknown>) {
    const data = await this.upstream.inspectProxies(body);
    return { ok: true, data };
  }

  @Post('import')
  async importProxies(@Body() body: Record<string, unknown>) {
    const data = await this.upstream.importProxies(body);
    return { ok: true, data };
  }

  @Post('batch-delete')
  async batchDeleteProxies(@Body() body: { items?: Array<{ id: string; revision?: number }> }) {
    const data = await this.upstream.batchDeleteProxies(body);
    return { ok: true, data };
  }

  @Post(':id/check')
  async checkProxy(
    @Param('id') id: string,
    @Body() body: { revision?: number; quality?: boolean },
  ) {
    const data = await this.upstream.checkProxy(id, body);
    return { ok: true, data };
  }
}
