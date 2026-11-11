const dropdownAnimations=new WeakMap();

/** Animate both directions, including reversal, without keeping closed links focusable. */
export function setAccountDropdown(dropdown,button,open) {
  if(button.getAttribute('aria-expanded')===String(open))return;
  const wasHidden=dropdown.hidden;
  const previous=dropdownAnimations.get(dropdown);
  const style=wasHidden?null:getComputedStyle(dropdown);
  const start=wasHidden?{opacity:0,transform:'translateY(calc(-1 * var(--menu-distance)))'}:{opacity:style.opacity,transform:style.transform};
  previous?.cancel();
  button.setAttribute('aria-expanded',String(open));
  dropdown.inert=!open;
  if(!open&&dropdown.contains(document.activeElement))button.focus();
  if(matchMedia('(prefers-reduced-motion:reduce)').matches||!dropdown.animate){dropdown.hidden=!open;return;}
  dropdown.hidden=false;
  const tokens=getComputedStyle(document.documentElement);
  const animation=dropdown.animate([start,open?{opacity:1,transform:'translateY(0)'}:{opacity:0,transform:'translateY(calc(-1 * var(--menu-distance)))'}],{
    duration:parseFloat(tokens.getPropertyValue('--duration-base')),
    easing:tokens.getPropertyValue('--ease-out').trim(),fill:'both'
  });
  dropdownAnimations.set(dropdown,animation);
  animation.finished.then(()=>{
    if(dropdownAnimations.get(dropdown)!==animation)return;
    dropdown.hidden=!open;
    dropdownAnimations.delete(dropdown);
    animation.cancel();
  }).catch(()=>{});
}

/** Retract desktop navigation without moving the page or hiding it from keyboard users. */
export function initNavigationMotion() {
  const header=document.getElementById('workspace-header');
  const reveal=document.getElementById('nav-reveal');
  if(!header||!reveal)return;
  const mobile=matchMedia('(max-width:640px)');
  const menu=header.querySelector('#main-nav');
  const menuButton=header.querySelector('#menu-button');
  const syncMenu=()=>{
    const closed=mobile.matches&&!menu.classList.contains('is-open');
    if(closed&&menu.contains(document.activeElement))menuButton?.focus();
    menu.inert=closed;
  };
  new MutationObserver(syncMenu).observe(menu,{attributes:true,attributeFilter:['class']});
  mobile.addEventListener('change',syncMenu);
  syncMenu();
  const desktop=matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine)');
  let timer;
  const show=()=>{
    clearTimeout(timer);
    header.classList.remove('is-retracted');
    reveal.classList.remove('is-visible');
  };
  const scheduleHide=(delay=450)=>{
    clearTimeout(timer);
    if(!desktop.matches)return;
    timer=setTimeout(()=>{
      const dropdown=header.querySelector('#nav-dropdown');
      if(header.matches(':hover')||header.contains(document.activeElement)||(dropdown&&!dropdown.hidden))return;
      header.classList.add('is-retracted');
      reveal.classList.add('is-visible');
    },delay);
  };
  header.addEventListener('pointerenter',show);
  header.addEventListener('pointerleave',()=>scheduleHide());
  header.addEventListener('focusin',show);
  header.addEventListener('focusout',()=>scheduleHide());
  reveal.addEventListener('pointerenter',show);
  reveal.addEventListener('focusin',show);
  reveal.addEventListener('pointerleave',()=>scheduleHide());
  reveal.addEventListener('click',()=>{
    show();
    header.querySelector('a,button')?.focus();
  });
  // Re-rendering navigation and closing an account menu must restart the idle check.
  new MutationObserver(()=>scheduleHide()).observe(header,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  desktop.addEventListener('change',()=>{show();scheduleHide();});
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const menu=header.querySelector('#main-nav');
    const menuButton=header.querySelector('#menu-button');
    if(menu?.classList.contains('is-open')){
      menu.classList.remove('is-open');
      menuButton?.setAttribute('aria-expanded','false');
      menuButton?.focus();
    }
  });
  scheduleHide(1800);
}
