import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Described } from '../http/describe';
import { HealthService } from './health.service';
import type { LivenessBody } from './health.service';

   
                        
  
                                                                                     
   
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Described({
    summary: 'The liveness of the process',
    description:
      'It touches no dependency, so it cannot fail because something slow is wrong. A process that is alive must not be restarted for a dependency it cannot reach.',
    tags: ['operations'],
    security: false,
    responses: { '200': 'The process is alive.' },
  })
  @Get()
  liveness(): LivenessBody {
    return this.health.liveness();
  }

  @Described({
    summary: 'Whether the service can serve',
    description:
      'It asks the database the same question the container asks, and answers with the time it took. When the database cannot be reached the answer is 503 and says only that the database was unavailable.',
    tags: ['operations'],
    security: false,
    responses: { '200': 'The service can serve.', '503': 'A dependency could not be reached.' },
  })
  @Described({
    summary: 'Whether the service can serve',
    description:
      'It asks the database the same question the container asks, and answers with the time it took. When the database cannot be reached the answer is 503 and says only that the database was unavailable.',
    tags: ['operations'],
    security: false,
    responses: { '200': 'The service can serve.', '503': 'A dependency could not be reached.' },
  })
  @Get('ready')
  async readiness(@Res() response: Response): Promise<void> {
    const answer = await this.health.readiness();
    response.status(answer.status === 'ok' ? 200 : 503).json(answer);
  }
}
