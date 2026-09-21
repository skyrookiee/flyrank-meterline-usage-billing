import type { UsageReservations } from '../metering/usage-reservations';
import type { Job } from './job-runner';

   
                         
  
                                                                                        
                                                                                           
                                                                                        
                      
   
export class UsageReservationSweepJob implements Job {
  readonly name = 'usage-reservation-sweep';

  constructor(private readonly reservations: UsageReservations) {}

  async body(): Promise<void> {
    await this.reservations.sweepExpired();
  }
}
