   
                                           
  
                                                                                     
                                                                                  
                                                                                          
                                                                        
   
export class StartupRefused extends Error {
  constructor(
    readonly phase: string,
    readonly reason: string,
    readonly remedy: string,
  ) {
    super(`${reason} ${remedy}`);
    this.name = 'StartupRefused';
  }
}
