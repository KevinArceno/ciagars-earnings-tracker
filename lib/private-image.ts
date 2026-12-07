export const MAX_IMAGE=5*1024*1024;
export function imageKind(bytes:Uint8Array){
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))return 'png';
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpg';
 if(bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'webp';
 return null;
}
export async function validateImage(file:File){
 if(!file.size||file.size>MAX_IMAGE)throw new Error('Choose an image up to 5 MB.');
 const kind=imageKind(new Uint8Array(await file.slice(0,12).arrayBuffer()));
 if(!kind||file.type!==({png:'image/png',jpg:'image/jpeg',webp:'image/webp'}[kind]))throw new Error('Choose a valid PNG, JPEG or WebP image.');
 const bitmap=await createImageBitmap(file);try{if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40000000)throw new Error('Image dimensions are too large.');}finally{bitmap.close();}
 return kind;
}
