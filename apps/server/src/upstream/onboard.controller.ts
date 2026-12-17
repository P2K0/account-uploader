import { Body, Controller, Delete, Param, Post } from '@nestjs/common';
import { UpstreamService } from './upstream.service.js';

@Controller('api/onboard')
export class OnboardController {
  constructor(private readonly upstream: UpstreamService) {}

  @Post('direct')
  async onboardDirect(@Body() body: Record<string, unknown>) {
    const data = await this.upstream.onboardDirect(body);
    return { ok: true, data };
  }

  @Post('batch')
  async onboardBatch(@Body() body: Record<string, unknown>) {
    const data = await this.upstream.onboardBatch(body);
    return { ok: true, data };
  }

  @Post('oauth/begin')
  async oauthBegin(@Body() body: Record<string, unknown>) {
    const data = await this.upstream.oauthBegin(body);
    return { ok: true, data };
  }

  @Post('oauth/:id/complete')
  async oauthComplete(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    const data = await this.upstream.oauthComplete(id, body);
    return { ok: true, data };
  }

  @Delete('oauth/:id')
  async oauthCancel(@Param('id') id: string) {
    const data = await this.upstream.oauthCancel(id);
    return { ok: true, data };
  }

  @Post('device/begin')
  async deviceBegin(@Body() body: Record<string, unknown>) {
    const data = await this.upstream.deviceBegin(body);
    return { ok: true, data };
  }

  @Post('device/:id/poll')
  async devicePoll(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    const data = await this.upstream.devicePoll(id, body);
    return { ok: true, data };
  }

  @Delete('device/:id')
  async deviceCancel(@Param('id') id: string) {
    const data = await this.upstream.deviceCancel(id);
    return { ok: true, data };
  }

  @Post('claude-container/begin')
  async claudeContainerBegin(@Body() body: Record<string, unknown>) {
    const data = await this.upstream.claudeContainerBegin(body);
    return { ok: true, data };
  }

  @Post('claude-container/:accountId/submit')
  async claudeContainerSubmit(
    @Param('accountId') accountId: string,
    @Body() body: { flow_id?: string; code?: string; activate?: boolean },
  ) {
    const data = await this.upstream.claudeContainerSubmit(accountId, body);
    return { ok: true, data };
  }

  @Post('claude-container/import-rt')
  async claudeContainerImportRt(@Body() body: Record<string, unknown>) {
    const data = await this.upstream.claudeContainerImportRt(body);
    return { ok: true, data };
  }

  @Delete('claude-container/:accountId/:flowId')
  async claudeContainerCancel(@Param('accountId') accountId: string, @Param('flowId') flowId: string) {
    const data = await this.upstream.claudeContainerCancel(accountId, flowId);
    return { ok: true, data };
  }
}
