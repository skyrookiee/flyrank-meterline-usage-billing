import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { HealthService } from './health.service';
import type { LivenessBody } from './health.service';

   
                        
  
                                                                                     
   
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  liveness(): LivenessBody {
    return this.health.liveness();
  }

  @Get('ready')
  async readiness(@Res() response: Response): Promise<void> {
    const answer = await this.health.readiness();
    response.status(answer.status === 'ok' ? 200 : 503).json(answer);
  }
}
