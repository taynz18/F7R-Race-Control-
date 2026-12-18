export const AVATAR_BUCKET='f7r-driver-avatars';
export function profilePhotoBytes(image){
 if(typeof image!=='string'||image.length>535000||!image.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(image))throw Error('Choose a photo using the upload button.');
 let bytes;try{bytes=Uint8Array.from(atob(image),c=>c.charCodeAt(0));}catch{throw Error('The photo could not be read. Choose it again.');}
 if(bytes.length>400000||bytes.length<20||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error('Use the photo picker to upload a JPEG image.');
 let offset=2;while(offset+8<bytes.length){if(bytes[offset]!==255)break;let marker=bytes[++offset];while(marker===255)marker=bytes[++offset];offset++;if(marker===218||marker===217)break;if(marker===1||marker>=208&&marker<=215)continue;const length=bytes[offset]*256+bytes[offset+1];if(length<2||offset+length>bytes.length)break;
  if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){const height=bytes[offset+3]*256+bytes[offset+4],width=bytes[offset+5]*256+bytes[offset+6];if(width<32||height<32||width>1024||height>1024)throw Error('Please use the upload button to resize your photo.');return bytes;}
  offset+=length;
 }throw Error('This photo is not a supported JPEG. Choose another image.');
}
export async function saveProfilePhoto({user,db,send,base,service,image}){
 const links=await db('f7r_career_links?user_id=eq.'+user.id+'&status=eq.approved&select=id,driver_key&limit=1');
 if(!links.length)throw Error('Link your driver profile and wait for approval before adding a photo.');
 const bytes=profilePhotoBytes(image),path=user.id+'/avatar.jpg';
 const r=await send(base+'/storage/v1/object/'+AVATAR_BUCKET+'/'+path,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'image/jpeg','x-upsert':'true','cache-control':'no-cache'},body:bytes});
 if(!r.ok)throw Error('Your photo could not upload. Please try again.');
 await db('f7r_career_avatars?on_conflict=user_id','POST',{user_id:user.id,object_path:path,updated_at:new Date().toISOString()});
 return {saved:true,driverKey:links[0].driver_key};
}
export async function profilePhotoUrl({driverKey,db,send,base,service}){
 const link=(await db('f7r_career_links?driver_key=eq.'+encodeURIComponent(driverKey)+'&status=eq.approved&select=user_id&limit=1'))[0];if(!link)return null;
 const avatar=(await db('f7r_career_avatars?user_id=eq.'+link.user_id+'&select=object_path,updated_at&limit=1'))[0];if(!avatar||avatar.object_path!==link.user_id+'/avatar.jpg')return null;
 const r=await send(base+'/storage/v1/object/sign/'+AVATAR_BUCKET+'/'+avatar.object_path,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:3600})});if(!r.ok)return null;
 const result=await r.json(),path=result.signedURL||result.signedUrl;if(typeof path!=='string'||!path.startsWith('/object/sign/'+AVATAR_BUCKET+'/'))return null;
 return base+'/storage/v1'+path;
}