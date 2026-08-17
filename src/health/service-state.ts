import { Injectable } from '@nestjs/common';

   
                                       
  
                                                                                           
                                                                                           
                                                  
   
@Injectable()
export class ServiceState {
  private draining = false;
  private inFlight = 0;
  private idleWaiters: (() => void)[] = [];

                                                                       
  beginDraining(): void {
    this.draining = true;
  }

  isDraining(): boolean {
    return this.draining;
  }

  requestStarted(): void {
    this.inFlight += 1;
  }

  requestFinished(): void {
    this.inFlight = Math.max(0, this.inFlight - 1);
    if (this.inFlight === 0) {
      const waiters = this.idleWaiters;
      this.idleWaiters = [];
      for (const waiter of waiters) {
        waiter();
      }
    }
  }

  requestsInFlight(): number {
    return this.inFlight;
  }

                                                        
  waitForIdle(): Promise<void> {
    if (this.inFlight === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.idleWaiters.push(resolve);
    });
  }
}
