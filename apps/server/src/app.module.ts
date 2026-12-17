import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AuthController } from './auth/auth.controller.js';
import { AuthMiddleware } from './auth/auth.middleware.js';
import { AuthService } from './auth/auth.service.js';
import { AppExceptionFilter } from './common/app-exception.filter.js';
import { HttpLoggerInterceptor } from './common/http-logger.interceptor.js';
import { AppLoggerService } from './common/logger.service.js';
import { SupplyHubController } from './supplyhub/supplyhub.controller.js';
import { SupplyHubService } from './supplyhub/supplyhub.service.js';
import { AccountsController } from './upstream/accounts.controller.js';
import { OnboardController } from './upstream/onboard.controller.js';
import { ProxiesController } from './upstream/proxies.controller.js';
import { StatusController } from './upstream/status.controller.js';
import { UpstreamService } from './upstream/upstream.service.js';
import { UsageController } from './upstream/usage.controller.js';
import { VendorsController } from './upstream/vendors.controller.js';

@Module({
  controllers: [
    AuthController,
    StatusController,
    AccountsController,
    VendorsController,
    UsageController,
    ProxiesController,
    OnboardController,
    SupplyHubController,
  ],
  providers: [
    AppLoggerService,
    UpstreamService,
    AuthService,
    SupplyHubService,
    { provide: APP_INTERCEPTOR, useClass: HttpLoggerInterceptor },
    { provide: APP_FILTER, useClass: AppExceptionFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(AuthMiddleware).forRoutes('api/*');
  }
}
