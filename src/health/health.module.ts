import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { ServiceState } from './service-state';

export { HEALTH_ROUTES } from './health-routes';

@Module({
  controllers: [HealthController],
  providers: [HealthService, ServiceState],
  exports: [HealthService, ServiceState],
})
export class HealthModule {}
