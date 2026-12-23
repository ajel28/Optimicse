/** Shared, framework-independent presentation primitives. */
import { MINIMUM_AGE } from './legal.js';
export const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const paths = {
 close:'<path d="m6 6 12 12M6 18 18 6"/>', eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>'
};
export function icon(name) { return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`; }
const uiButton = (label, variant, attrs) => `<button type="button" class="button button--${variant}" ${attrs}>${escapeHtml(label)}</button>`;
export function avatar(name, { src = '' } = {}) { return `<span class="avatar">${src ? `<img src="${escapeHtml(src)}" alt="" width="96" height="96">` : `<span aria-hidden="true">${escapeHtml(name.trim().replace(/^@/, '').charAt(0).toUpperCase() || '?')}</span>`}</span>`; }
export function segmented(name,options,value){return `<div class="segmented" role="group">${options.map(o=>`<label><input type="radio" name="${escapeHtml(name)}" value="${escapeHtml(o.value)}" ${o.value===value?'checked':''}><span>${escapeHtml(o.label)}</span></label>`).join('')}</div>`;}
let dialogCounter=0;
export function openDialog({title,content,confirmLabel="",danger=false,onConfirm}={}) {
 const before=document.activeElement;const dialog=document.createElement('dialog');const id=`ui-dialog-${++dialogCounter}`;
 dialog.className='dialog';dialog.setAttribute('aria-labelledby',id);
 dialog.innerHTML=`<div class="dialog-head"><h2 id="${id}">${escapeHtml(title)}</h2><button type="button" class="icon-button" data-dialog-close aria-label="Close">${icon('close')}</button></div><div class="dialog-content">${content||''}</div>${confirmLabel?`<div class="actions">${uiButton('Cancel','soft','data-dialog-close')}${uiButton(confirmLabel,danger?'danger':'primary','data-dialog-confirm')}</div>`:''}`;
 const finish=()=>{dialog.remove();before?.isConnected&&before.focus();};dialog.addEventListener('close',finish,{once:true});dialog.addEventListener('click',async e=>{if(e.target===dialog||e.target.closest('[data-dialog-close]'))dialog.close();if(e.target.closest('[data-dialog-confirm]')){const button=e.target.closest('button');button.disabled=true;try{await onConfirm?.(dialog);dialog.close();}catch(error){button.disabled=false;let status=dialog.querySelector('[data-dialog-error]');if(!status){status=document.createElement('p');status.dataset.dialogError='';status.setAttribute('role','alert');dialog.append(status);}status.textContent=error.message||'Please try again.';}}});
 document.body.append(dialog);dialog.showModal();return dialog;
}
export function confirmDialog({title="Are you sure?",message,confirmLabel="Confirm",danger=false}={}) {return new Promise(resolve=>{let accepted=false;const d=openDialog({title,content:`<p>${escapeHtml(message)}</p>`,confirmLabel,danger,onConfirm:()=>{accepted=true;}});d.addEventListener('close',()=>resolve(accepted),{once:true});});}
/** Asks a new account for its role, and asks again if the question is dismissed. */
export function chooseRole() {
 return new Promise(resolve=>{const ask=()=>{let role='';openDialog({title:'How will you use OPTIMICSE?',content:`${segmented('new-role',[{value:'player',label:'Player'},{value:'coach',label:'Coach'}],'')}<p>You can’t change this later. By continuing, you confirm that you’re at least ${MINIMUM_AGE} and agree to the <a href="/#/terms" target="_blank" rel="noopener">terms</a> and <a href="/#/privacy" target="_blank" rel="noopener">privacy policy</a>.</p>`,confirmLabel:'Continue',onConfirm:dialog=>{role=dialog.querySelector('[name="new-role"]:checked')?.value;if(!role)throw new Error('Choose player or coach.');}})
  .addEventListener('close',()=>role?resolve(role):setTimeout(ask),{once:true});};ask();});
}
