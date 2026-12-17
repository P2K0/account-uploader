import { Controller, Get, Post, Query } from '@nestjs/common';
import { UpstreamService } from './upstream.service.js';

@Controller('api')
export class StatusController {
  constructor(private readonly upstream: UpstreamService) {}

  @Get('status')
  async getStatus(@Query('verify') verify?: string) {
    const data = await this.upstream.getStatus({
      verify: verify === '1' || verify === 'true',
    });
    return { ok: true, data };
  }

  @Post('reconnect')
  async reconnect() {
    await this.upstream.login();
    const data = await this.upstream.getStatus();
    return { ok: true, data };
  }

  @Get('options')
  async getOptions() {
    const data = await this.upstream.getOptions();
    return { ok: true, data };
  }

  @Get('dashboard')
  async getDashboard(
    @Query('window') window?: string,
    @Query('provider') provider?: string,
    @Query('start_date') startDate?: string,
    @Query('end_date') endDate?: string,
  ) {
    const data = await this.upstream.getDashboard({
      window: window ? String(window) : '',
      provider: provider ? String(provider) : '',
      start_date: startDate ? String(startDate) : '',
      end_date: endDate ? String(endDate) : '',
    });
    return { ok: true, data };
  }
}
