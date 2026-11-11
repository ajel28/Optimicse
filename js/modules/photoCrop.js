import { openDialog, escapeHtml } from './ui.js';
/** Crop on-device; only the square final avatar is persisted. */
export async function cropPhoto(dataUrl){
 const image=new Image();image.src=dataUrl;await image.decode();
 return new Promise(resolve=>{let accepted=false;let zoom=1,x=50,y=50;const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;canvas.className='crop-preview';canvas.setAttribute('aria-label','Preview of your cropped profile photo');
 const dialog=openDialog({title:'Make it yours',content:'<p>Center your photo, then adjust the crop. Only the final square image is saved.</p><div id="crop-canvas"></div><label class="field-label" for="crop-zoom">Zoom</label><input type="range" id="crop-zoom" min="1" max="3" step="0.05" value="1"><label class="field-label" for="crop-x">Horizontal position</label><input type="range" id="crop-x" min="0" max="100" value="50"><label class="field-label" for="crop-y">Vertical position</label><input type="range" id="crop-y" min="0" max="100" value="50">',confirmLabel:'Use this photo',onConfirm:()=>{accepted=true;resolve(canvas.toDataURL('image/webp',.85));}});
 dialog.querySelector('#crop-canvas').append(canvas);
 const draw=()=>{const size=Math.min(image.naturalWidth,image.naturalHeight)/zoom;const left=(image.naturalWidth-size)*x/100;const top=(image.naturalHeight-size)*y/100;canvas.getContext('2d').drawImage(image,left,top,size,size,0,0,512,512);};draw();
 dialog.addEventListener('input',event=>{if(event.target.id==='crop-zoom')zoom=Number(event.target.value);if(event.target.id==='crop-x')x=Number(event.target.value);if(event.target.id==='crop-y')y=Number(event.target.value);draw();});
 dialog.addEventListener('close',()=>{if(!accepted)resolve(null);},{once:true});
 });
}
