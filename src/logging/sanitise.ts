   
                                                                       
  
                                                                                     
                                                                               
   

export const MAX_STRING_LENGTH = 512;

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

export function sanitise(text: string): string {
  const stripped = text.replace(CONTROL_CHARACTERS, '');
  return stripped.length <= MAX_STRING_LENGTH ? stripped : stripped.slice(0, MAX_STRING_LENGTH);
}
