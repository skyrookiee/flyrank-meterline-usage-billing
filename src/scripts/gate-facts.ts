   
                                               
  
                                                                                        
                                                                                     
                        
   

import { deliveryFacts } from './gate-facts-delivery';
import { deliveryRecordFacts } from './gate-facts-delivery-records';
import { projectFacts } from './gate-facts-project';

   
                                                 
  
                                      
   
export function facts() {
  const project = projectFacts();
  const delivery = deliveryFacts(project);
  const records = deliveryRecordFacts(project, delivery);

  return { ...project, ...delivery, ...records };
}

export type Facts = ReturnType<typeof facts>;
