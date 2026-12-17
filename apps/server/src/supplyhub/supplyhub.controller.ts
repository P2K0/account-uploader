import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { SupplyHubService } from './supplyhub.service.js';

@Controller('api/supplyhub')
export class SupplyHubController {
  constructor(private readonly supplyHub: SupplyHubService) {}

  @Get('status')
  async getStatus(@Query('verify') verify?: string) {
    const data = await this.supplyHub.getStatus({
      verify: verify === '1' || verify === 'true',
    });
    return { ok: true, data };
  }

  @Post('reconnect')
  async reconnect() {
    await this.supplyHub.login();
    const data = await this.supplyHub.getStatus();
    return { ok: true, data };
  }

  @Get('nevermore/options')
  async getNevermoreOptions(@Query('refresh') refresh?: string) {
    const data = await this.supplyHub.getNevermoreOptions({
      refresh: refresh === '1' || refresh === 'true',
    });
    return { ok: true, data };
  }

  @Get('nevermore/dashboard')
  async getNevermoreDashboard() {
    const data = await this.supplyHub.getNevermoreDashboard();
    return { ok: true, data };
  }

  @Get('nevermore/accounts')
  async listNevermoreAccounts(@Query() query: Record<string, string>) {
    const data = await this.supplyHub.listNevermoreAccounts({
      limit: query.limit || 20,
      offset: query.offset || 0,
      client_type: query.client_type || '',
      q: query.q || '',
      status: query.status || '',
      include_amounts: query.include_amounts ?? '1',
    });
    return { ok: true, data };
  }

  @Post('nevermore/batch-jobs/precheck')
  async precheckBatchJob(@Body() body: Record<string, unknown>) {
    const data = await this.supplyHub.precheckBatchJob(body);
    return { ok: true, data };
  }

  @Post('nevermore/batch-jobs')
  async createBatchJob(@Body() body: Record<string, unknown>) {
    const data = await this.supplyHub.createBatchJob(body);
    return { ok: true, data };
  }

  @Get('nevermore/batch-jobs')
  async listBatchJobs(@Query() query: Record<string, string>) {
    const data = await this.supplyHub.listBatchJobs({
      limit: query.limit || 20,
      offset: query.offset || 0,
    });
    return { ok: true, data };
  }

  @Get('nevermore/batch-jobs/:id/rows')
  async getBatchJobRows(@Param('id') id: string) {
    const data = await this.supplyHub.getBatchJobRows(id);
    return { ok: true, data };
  }

  @Post('nevermore/batch-jobs/:id/stop')
  async stopBatchJob(@Param('id') id: string) {
    const data = await this.supplyHub.stopBatchJob(id);
    return { ok: true, data };
  }

  @Post('nevermore/self-login/start')
  async selfLoginStart(@Body() body: Record<string, unknown>) {
    const data = await this.supplyHub.selfLoginStart(body);
    return { ok: true, data };
  }

  @Post('nevermore/self-login/:id/auth-start')
  async selfLoginAuthStart(@Param('id') id: string, @Body() body: { reauth?: boolean }) {
    const data = await this.supplyHub.selfLoginAuthStart(id, body);
    return { ok: true, data };
  }

  @Post('nevermore/self-login/:id/callback')
  async selfLoginCallback(@Param('id') id: string, @Body() body: { callback?: string; reauth?: boolean }) {
    const data = await this.supplyHub.selfLoginCallback(id, body);
    return { ok: true, data };
  }

  @Get('nevermore/self-login/:id/status')
  async selfLoginStatus(@Param('id') id: string, @Query('reauth') reauth?: string) {
    const data = await this.supplyHub.selfLoginStatus(id, {
      reauth: reauth === '1' || reauth === 'true',
    });
    return { ok: true, data };
  }

  @Post('nevermore/self-login/:id/abandon')
  async selfLoginAbandon(@Param('id') id: string) {
    const data = await this.supplyHub.selfLoginAbandon(id);
    return { ok: true, data };
  }

  @Get('nevermore/deliveries')
  async listDeliveries(@Query() query: Record<string, string>) {
    const data = await this.supplyHub.listDeliveries({
      limit: query.limit || 20,
      offset: query.offset || 0,
      q: query.q || '',
      state: query.state || '',
    });
    return { ok: true, data };
  }

  @Post('nevermore/deliveries')
  async createDelivery(@Body() body: Record<string, unknown>) {
    const data = await this.supplyHub.createDelivery(body);
    return { ok: true, data };
  }

  @Get('rt-extractor/auth-url')
  async rtExtractorAuthUrl() {
    const data = await this.supplyHub.rtExtractorAuthUrl();
    return { ok: true, data };
  }

  @Post('rt-extractor/exchange')
  async rtExtractorExchange(@Body() body: { callback_url?: string; redirect_uri?: string }) {
    const data = await this.supplyHub.rtExtractorExchange(body);
    return { ok: true, data };
  }

  @Get('rt-extractor/records')
  async rtExtractorRecords() {
    const data = await this.supplyHub.rtExtractorRecords();
    return { ok: true, data };
  }

  @Get('newapi/dashboard')
  async getNewApiDashboard(@Query('hours') hours?: string) {
    const data = await this.supplyHub.getNewApiDashboard({
      hours: hours || 24,
    });
    return { ok: true, data };
  }

  @Get('newapi/options')
  async getNewApiOptions(@Query('protocol') protocol?: string) {
    const data = await this.supplyHub.getNewApiOptions(protocol || 'openai');
    return { ok: true, data };
  }

  @Post('newapi/resources')
  async createResource(@Body() body: Record<string, unknown>) {
    const data = await this.supplyHub.createResource(body);
    return { ok: true, data };
  }

  @Post('newapi/channels/:id/probe')
  async probeChannel(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    const data = await this.supplyHub.probeChannel(id, body);
    return { ok: true, data };
  }

  @Post('newapi/channels/:id/enable')
  async enableChannel(@Param('id') id: string) {
    const data = await this.supplyHub.enableChannel(id);
    return { ok: true, data };
  }

  @Post('newapi/channels/:id/disable')
  async disableChannel(@Param('id') id: string) {
    const data = await this.supplyHub.disableChannel(id);
    return { ok: true, data };
  }

  @Post('newapi/tasks/:id/retry')
  async retryTask(@Param('id') id: string) {
    const data = await this.supplyHub.retryTask(id);
    return { ok: true, data };
  }

  @Post('newapi/sites/:id/test')
  async testSite(@Param('id') id: string) {
    const data = await this.supplyHub.testSite(id);
    return { ok: true, data };
  }
}
