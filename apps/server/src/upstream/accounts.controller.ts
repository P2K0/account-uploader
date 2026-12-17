import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { UpstreamService } from './upstream.service.js';

@Controller('api/accounts')
export class AccountsController {
  constructor(private readonly upstream: UpstreamService) {}

  @Get()
  async listAccounts(@Query() query: Record<string, string>) {
    const data = await this.upstream.listAccounts({
      page: query.page || 1,
      limit: query.limit || 20,
      q: query.q || '',
      provider: query.provider || '',
      status: query.status || '',
      group: query.group || '',
      account_type: query.account_type || '',
      include_runtime: query.include_runtime ?? '1',
      include_revenue: query.include_revenue ?? '1',
    });
    return { ok: true, data };
  }

  // 静态路径置于 :id 动态路由之前，避免被 :id 捕获
  @Get('archived')
  async listArchivedAccounts(@Query() query: Record<string, string>) {
    const data = await this.upstream.listArchivedAccounts({
      page: query.page || 1,
      limit: query.limit || 20,
    });
    return { ok: true, data };
  }

  @Patch(':id/status')
  async patchStatus(@Param('id') id: string, @Body() body: { status?: string; revision?: number }) {
    const data = await this.upstream.patchAccountStatus(id, body);
    return { ok: true, data };
  }

  @Post(':id/refresh-auth')
  async refreshAuth(@Param('id') id: string, @Body() body: { revision?: number }) {
    const data = await this.upstream.refreshAccountAuth(id, body);
    return { ok: true, data };
  }

  @Post(':id/probe-quota')
  async probeQuota(@Param('id') id: string) {
    const data = await this.upstream.probeAccountQuota(id);
    return { ok: true, data };
  }

  @Put(':id/proxy')
  async assignProxy(
    @Param('id') id: string,
    @Body() body: { revision?: number; proxy_id?: string; proxy_revision?: number },
  ) {
    const data = await this.upstream.assignAccountProxy(id, body);
    return { ok: true, data };
  }

  @Delete(':id')
  async deleteAccount(@Param('id') id: string, @Body() body: { revision?: number }) {
    const data = await this.upstream.deleteAccount(id, body);
    return { ok: true, data };
  }

  @Post('batch/status')
  async batchPatchStatus(
    @Body() body: { items?: Array<{ id: string; revision?: number }>; status?: 'ready' | 'paused' },
  ) {
    const data = await this.upstream.batchPatchAccountStatus(body);
    return { ok: true, data };
  }

  @Post('batch/refresh-auth')
  async batchRefreshAuth(@Body() body: { items?: Array<{ id: string; revision?: number }> }) {
    const data = await this.upstream.batchRefreshAccountAuth(body);
    return { ok: true, data };
  }

  @Post('batch/delete')
  async batchDelete(@Body() body: { items?: Array<{ id: string; revision?: number }> }) {
    const data = await this.upstream.batchDeleteAccounts(body);
    return { ok: true, data };
  }

  @Post('batch/archive')
  async batchArchive(@Body() body: { items?: Array<{ id: string; revision?: number }> }) {
    const data = await this.upstream.bulkArchiveAccounts(body);
    return { ok: true, data };
  }
}
