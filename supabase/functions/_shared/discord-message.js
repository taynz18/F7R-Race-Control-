// Legacy action rows and Components V2 containers share the same button IDs.
export function messageComponents(components=[]){
 return components.flatMap(component=>[component,...messageComponents(component.components||[])]);
}
export function messageActionRows(message={}){
 return messageComponents(message.components).filter(component=>component.type===1);
}
export function attendanceHeader(message={}){
 return message.content||messageComponents(message.components).find(component=>component.type===10&&component.content?.startsWith('**F7R race check-in**'))?.content||'';
}
export function messageArtwork(message={}){
 return messageComponents(message.components).filter(component=>component.type===12).flatMap(component=>component.items||[]).find(item=>item.description==='Race artwork')?.media?.url;
}
