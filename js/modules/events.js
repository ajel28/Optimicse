/** Event listeners for the account, team and settings forms, with cleanup when the page changes. */
import { confirmDialog, openDialog } from "./ui.js";
import { request } from "./api.js";
import { cropPhoto } from "./photoCrop.js";
import { navigate, route as renderRoute, showToast } from "./router.js";
import { clearAccountData, getState, setState } from "./state.js";
import { saveAccount } from "./account.js";
import { debounce, esc } from "./utils.js";
import { validateField, validateForm, clearFormErrors } from "./validation.js";
import { heightFromFields } from "./height.js";
import { renderHeightInputs } from "./renderers/profile.js";
import { sessionsCsv, ymd } from "./training.js";
import { isNative, pickPhoto } from "./native.js";
import { setMode } from "./theme.js";
import { checkUsername, USERNAME_RE, normalizeUsername } from "./usernames.js";
import {
  loginWithRedirect,
  logout as auth0Logout,
  signupWithCredentials,
  saveUserMeta,
} from "./auth0.js";

/**
 * Bind a username input to live availability checking.
 * Shows a hint under the field; exposes `isTaken()` for submit gates.
 */
function bindUsernameAvailability(input, statusEl, exclude = "") {
  if (!input) return { isTaken: () => false };
  let knownTaken = false;

  const update = async () => {
    const value = input.value.trim();
    if (!value) {
      knownTaken = false;
      if (statusEl) { statusEl.textContent = ""; statusEl.className = "field-hint"; }
      return;
    }
    if (!USERNAME_RE.test(value)) {
      knownTaken = false;
      if (statusEl) { statusEl.textContent = "3\u201320 letters, numbers, . _ -"; statusEl.className = "field-hint"; }
      return;
    }
    if (statusEl) { statusEl.textContent = "Checking\u2026"; statusEl.className = "field-hint"; }
    const result = await checkUsername(value, exclude);
    if (result && result.valid) {
      knownTaken = !result.available;
      if (statusEl) {
        statusEl.textContent = result.available ? "\u2713 available" : "That username is taken";
        statusEl.className = result.available ? "field-hint is-ok" : "field-hint is-error";
      }
    }
  };

  const debounced = debounce(update, 400);
  const onInput = () => debounced();
  const onBlur = () => { debounced.cancel ? debounced.cancel() : null; update(); };
  input.addEventListener("input", onInput);
  input.addEventListener("blur", onBlur);
  return {
    isTaken: () => knownTaken,
    destroy: () => {
      input.removeEventListener("input", onInput);
      input.removeEventListener("blur", onBlur);
    },
  };
}

/**
 * Require a signed-in user before allowing data to be saved.
 * Returns true when the user may proceed, otherwise navigates to
 * the auth page, shows a toast, and returns false.
 */
function requireAuth() {
  const state = getState();
  if (state.user) return true;
  navigate("auth");
  showToast("Sign in to save your data");
  return false;
}

function setFieldInputError(input, message) {
  if (!input) return;
  input.setAttribute("aria-invalid", "true");
  let errorDisplay =
    input.nextElementSibling && input.nextElementSibling.classList.contains("input-error")
      ? input.nextElementSibling
      : null;
  if (!errorDisplay) {
    errorDisplay = document.createElement("div");
    errorDisplay.className = "input-error";
    input.parentNode.insertBefore(errorDisplay, input.nextSibling);
  }
  errorDisplay.textContent = message;
}

export function bindEvents(route) {
  const cleanupFunctions = [];
  const bind = { training: bindTrainingEvents, auth: bindAuthEvents, profile: bindProfileEvents, team: bindTeamEvents, settings: bindSettingsEvents }[route];
  bind?.(cleanupFunctions);
  return () => cleanupFunctions.forEach((fn) => fn());
}

function bindTrainingEvents(cleanupFunctions) {
  const button = document.querySelector("#export-csv");
  if (!button) return;
  const download = () => {
    const sessions = getState().sessions.slice().sort((a, b) => b.date.localeCompare(a.date));
    const url = URL.createObjectURL(new Blob(["\ufeff", sessionsCsv(sessions)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `optimicse-training-${ymd(new Date())}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  button.addEventListener("click", download);
  cleanupFunctions.push(() => button.removeEventListener("click", download));
}

function bindSettingsEvents(cleanupFunctions) {
  const form = document.querySelector("#settings-form");
  const change = async ({ target }) => {
    if (target.name === "appearance") { setMode(target.value); return; }
    if (target.id !== "opto-enabled") return;
    const enabled = target.checked;
    const status = document.querySelector("#opto-status");
    target.disabled = true;
    status.textContent = "Saving…";
    try {
      await saveAccount((data) => ({ settings: { ...data.settings, optoEnabled: enabled } }));
      setState({ opto: null });
      status.textContent = enabled ? "Opto is on." : "Opto is off.";
    } catch (error) {
      target.checked = !enabled;
      status.textContent = `${error.message} Your setting hasn’t changed.`;
    } finally {
      target.disabled = false;
    }
  };
  form?.addEventListener("change", change);
  cleanupFunctions.push(() => form?.removeEventListener("change", change));
  const remove = document.querySelector("#delete-account");
  remove?.addEventListener("click", confirmDeletion);
  cleanupFunctions.push(() => remove?.removeEventListener("click", confirmDeletion));
}

function confirmDeletion() {
  openDialog({
    title: "Delete your account?",
    content: `<p>You can’t undo this. Download your sessions from Training first if you want a copy.</p>
      <div class="form-field"><label class="field-label" for="delete-confirm">Type DELETE to confirm</label><input class="field-input" id="delete-confirm" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="10"></div>`,
    confirmLabel: "Delete my account",
    danger: true,
    onConfirm: async (dialog) => {
      if (dialog.querySelector("#delete-confirm").value.trim().toUpperCase() !== "DELETE") throw new Error("Type DELETE to confirm.");
      await request("/api/account", { method: "DELETE" });
      clearAccountData();
      await auth0Logout();
    },
  });
}

function bindAuthEvents(cleanupFunctions) {
  const login=document.querySelector('#secure-login');
  const tabs=[...document.querySelectorAll('[data-auth-mode]')];
  const showTab=(tab)=>{tabs.forEach(t=>{const on=t===tab;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;document.getElementById(t.getAttribute('aria-controls')).hidden=!on;});};
  tabs.forEach((tab,i)=>{const click=()=>showTab(tab);const key=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;showTab(tabs[next]);tabs[next].focus();}};tab.addEventListener('click',click);tab.addEventListener('keydown',key);cleanupFunctions.push(()=>{tab.removeEventListener('click',click);tab.removeEventListener('keydown',key);});});
  if(login){const handler=async()=>{login.disabled=true;const message=document.querySelector('#login-message');try{await loginWithRedirect();}catch(error){login.disabled=false;message.textContent='Couldn’t open secure sign-in. Please try again.';}};login.addEventListener('click',handler);cleanupFunctions.push(()=>login.removeEventListener('click',handler));}
  document.querySelectorAll('[data-password-toggle]').forEach(button=>{const handler=()=>{const input=document.getElementById(button.dataset.passwordToggle);const show=input.type==='password';input.type=show?'text':'password';button.setAttribute('aria-pressed',String(show));button.setAttribute('aria-label',show?'Hide password':'Show password');};button.addEventListener('click',handler);cleanupFunctions.push(()=>button.removeEventListener('click',handler));});
  const logout=document.querySelector('#logout-button');if(logout){const handler=()=>auth0Logout();logout.addEventListener('click',handler);cleanupFunctions.push(()=>logout.removeEventListener('click',handler));}
  const form=document.querySelector('#signup-form');if(!form)return;
  const availability=bindUsernameAvailability(form.querySelector('#auth-username'),form.querySelector('#auth-username-status'));cleanupFunctions.push(()=>availability.destroy());
  const handle=async e=>{e.preventDefault();if(!validateForm(form))return;if(availability.isTaken()){setFieldInputError(form.querySelector('#auth-username'),'That username is already in use.');return;}const data=new FormData(form);const button=form.querySelector('[type="submit"]');const message=form.querySelector('#signup-message');button.disabled=true;button.setAttribute('aria-busy','true');message.textContent='Creating your account…';try{await signupWithCredentials(data.get('email'),data.get('password'));saveUserMeta({name:data.get('name'),username:normalizeUsername(data.get('username')),role:data.get('role')||'player'});message.textContent='Account created. Opening secure sign-in…';await loginWithRedirect({authorizationParams:{login_hint:data.get('email')}});}catch(error){message.textContent=error.message||'Couldn’t create your account. Please try again.';message.className='form-message error';}finally{button.disabled=false;button.removeAttribute('aria-busy');}};
  form.addEventListener('submit',handle);cleanupFunctions.push(()=>form.removeEventListener('submit',handle));
}

function bindProfileEvents(cleanupFunctions) {
  const profileForm = document.querySelector("#profile-form");
  const photoInput = document.querySelector("#photo-input");
  const photoPreview = document.querySelector("#profile-photo-preview");
  const removePhoto = document.querySelector("#remove-photo");
  const photoMessage = document.querySelector("#photo-message");
  const profileMessage = document.querySelector("#profile-message");
  const bioTextarea = document.querySelector("#pf-bio");
  const state0 = getState();
  let pendingPhoto=state0.profile?.photo||'';let photoDirty=false;let heightDraft={...(state0.profile||{})};
  let baseline=profileForm?JSON.stringify([...new FormData(profileForm)]):'';
  const dirty=()=>{const bar=document.getElementById('profile-save-bar');if(bar)bar.hidden=!(photoDirty||JSON.stringify([...new FormData(profileForm)])!==baseline);};
  profileForm?.addEventListener('input',dirty);profileForm?.addEventListener('change',dirty);cleanupFunctions.push(()=>{profileForm?.removeEventListener('input',dirty);profileForm?.removeEventListener('change',dirty);});
  const overlay=document.getElementById('photo-overlay');if(overlay&&!isNative()){const click=()=>photoInput?.click();overlay.addEventListener('click',click);cleanupFunctions.push(()=>overlay.removeEventListener('click',click));}
  const weightToggle=document.getElementById('pf-weight-unit-toggle');let weightUnit=state0.profile?.weightUnit||'kg';
  const weightChange=event=>{if(event.target.name!=='weightUnit')return;const input=document.getElementById('pf-weight');const next=event.target.value;if(input?.value&&next!==weightUnit){const value=Number(input.value);input.value=(next==='lb'?value*2.2046226218:value/2.2046226218).toFixed(1);}weightUnit=next;dirty();};weightToggle?.addEventListener('change',weightChange);cleanupFunctions.push(()=>weightToggle?.removeEventListener('change',weightChange));

  const usernameInput = profileForm?.querySelector("#pf-username");
  const usernameStatus = profileForm?.querySelector("#pf-username-status");
  const usernameAvailability = usernameInput
    ? bindUsernameAvailability(usernameInput, usernameStatus, state0?.user?.username || state0?.profile?.username || "")
    : { isTaken: () => false, destroy: () => {} };
  cleanupFunctions.push(() => usernameAvailability.destroy());

  // Photo upload
  const applyPhotoDataUrl = (dataUrl) => {
    const state = getState();
    if (!state.user) {
      navigate("auth");
      showToast("Sign in to save your profile");
      return;
    }
    pendingPhoto=dataUrl;photoDirty=true;dirty();

    if (photoPreview) {
      photoPreview.innerHTML = `<img src="${dataUrl}" alt="Profile photo">`;
    }

    // Add remove button if not present
    if (!removePhoto) {
      const wrap = photoPreview.parentElement.querySelector(".actions");
      if (wrap) {
        const btn = document.createElement("button");
        btn.className = "button button--plain button--sm";
        btn.id = "remove-photo";
        btn.type = "button";
        btn.textContent = "Remove photo";
        wrap.appendChild(btn);
        btn.addEventListener("click", handleRemovePhoto);
      }
    }

    showToast("Photo ready. Save changes to keep it.");
  };

  if (photoInput) {
    const handlePhoto = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const validTypes = ["image/jpeg", "image/png", "image/webp"];
      if (!validTypes.includes(file.type)) {
        if (photoMessage) {
          photoMessage.textContent = "Please upload a JPG, PNG, or WebP image";
          photoMessage.className = "form-message error";
        }
        photoInput.value = "";
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        if (photoMessage) {
          photoMessage.textContent = "Image must be under 5 MB";
          photoMessage.className = "form-message error";
        }
        photoInput.value = "";
        return;
      }

      if (photoMessage) {
        photoMessage.textContent = "";
        photoMessage.className = "form-message";
      }

      const reader = new FileReader();
      reader.onload = async () => {try{const cropped=await cropPhoto(reader.result);if(cropped)applyPhotoDataUrl(cropped);}catch{if(photoMessage){photoMessage.textContent="That image could not be opened. Try a different photo.";photoMessage.className="form-message error";}}};
      reader.readAsDataURL(file);
    };

    photoInput.addEventListener("change", handlePhoto);
    cleanupFunctions.push(() => photoInput.removeEventListener("change", handlePhoto));

    // Native shell: tapping the overlay drives the camera / gallery
    if (isNative()) {
      const overlay = document.querySelector("#photo-overlay");
      const handleNativeTap = async (e) => {
        e.preventDefault();
        const result = await pickPhoto();
        if (!result || !result.dataUrl) return;
        const estimatedBytes = Math.round(result.dataUrl.length * 0.75);
        if (estimatedBytes > 5 * 1024 * 1024) {
          if (photoMessage) {
            photoMessage.textContent = "Image must be under 5 MB";
            photoMessage.className = "form-message error";
          }
          return;
        }
        if (photoMessage) {
          photoMessage.textContent = "";
          photoMessage.className = "form-message";
        }
        const cropped=await cropPhoto(result.dataUrl);if(cropped)applyPhotoDataUrl(cropped);
      };
      if (overlay) {
        overlay.addEventListener("click", handleNativeTap);
        cleanupFunctions.push(() => overlay.removeEventListener("click", handleNativeTap));
      }
    }
  }

  // Photo remove
  function handleRemovePhoto() {
    if (!requireAuth()) return;
    const state = getState();
    const profile = { ...(state.profile || {}), photo: "" };
    pendingPhoto="";photoDirty=true;dirty();

    if (photoPreview) {
      const initial = (profile.firstName || state.user?.name || state.user?.email || "?").charAt(0).toUpperCase();
      photoPreview.innerHTML = `<span>${esc(initial)}</span>`;
    }

    const btn = document.querySelector("#remove-photo");
    if (btn) btn.remove();

    if (photoMessage) {
      photoMessage.textContent = "";
      photoMessage.className = "form-message";
    }

    showToast("Photo removed from preview. Save changes to keep it.");
  }

  if (removePhoto) {
    removePhoto.addEventListener("click", handleRemovePhoto);
    cleanupFunctions.push(() => removePhoto.removeEventListener("click", handleRemovePhoto));
  }

  // Bio character count
  if (bioTextarea) {
    const hint = bioTextarea.parentElement.querySelector(".field-hint");
    const updateCount = () => {
      if (hint) hint.textContent = `${bioTextarea.value.length}/280`;
    };
    bioTextarea.addEventListener("input", updateCount);
    cleanupFunctions.push(() => bioTextarea.removeEventListener("input", updateCount));
  }

  // Unit changes operate on an unsaved draft, preserving the physical value.
  const heightUnitToggle=document.getElementById('pf-height-unit-toggle');
  function readHeight(unit) {
    const fields = profileForm.elements;
    return heightFromFields(unit, fields.height?.value ?? '', fields.heightFt?.value ?? '',
      fields.heightIn?.value ?? '', heightDraft.height);
  }
  function heightChange(event) {
    if (event.target.name !== 'heightUnit') return;
    const oldUnit = heightDraft.heightUnit || 'ft';
    try {
      heightDraft.height = readHeight(oldUnit);
      heightDraft.heightUnit = event.target.value;
      document.getElementById('pf-height-inputs').innerHTML = renderHeightInputs(heightDraft);
      profileMessage.textContent = '';
      dirty();
    } catch (error) {
      profileForm.elements.heightUnit.value = oldUnit;
      profileMessage.textContent = error.message;
      profileMessage.className = 'form-message error';
    }
  }
  heightUnitToggle?.addEventListener('change', heightChange);
  cleanupFunctions.push(() => heightUnitToggle?.removeEventListener('change', heightChange));

  // Profile form save
  if (profileForm) {
    const handleSave = async (e) => {
      e.preventDefault();
      if (!requireAuth()) return;
      clearFormErrors(profileForm);

      const inputs = profileForm.querySelectorAll("[data-validate]");
      let isValid = true;
      inputs.forEach((input) => {
        const rules = input.dataset.validate?.split(",").map((r) => r.trim()) || [];
        if (rules.length > 0 && !validateField(input, rules)) {
          isValid = false;
        }
      });

      if (!isValid) {
        if (profileMessage) {
          profileMessage.textContent = "Please fix the errors above";
          profileMessage.className = "form-message error";
        }
        return;
      }

      const formData = new FormData(profileForm);
      const state = getState();

      const proposedUsername = normalizeUsername(formData.get("username"));
      const ownUsername = normalizeUsername(state.user?.username || state.profile?.username || "");
      if (proposedUsername && proposedUsername !== ownUsername && usernameAvailability.isTaken()) {
        if (profileMessage) {
          profileMessage.textContent = "That username is taken";
          profileMessage.className = "form-message error";
        }
        return;
      }

      const heightUnit = formData.get("heightUnit") || "ft";
      let height;
      try {
        height = readHeight(heightUnit);
        heightDraft.height = height;
      } catch (error) {
        profileMessage.textContent = error.message;
        profileMessage.className = 'form-message error';
        return;
      }

      const username = normalizeUsername(formData.get("username"));

      const fields = {
        username,
        firstName: formData.get("firstName") || "",
        lastName: formData.get("lastName") || "",
        dob: formData.get("dob") || "",
        sport: formData.get("sport"),
        height,
        heightUnit,
        bio: formData.get("bio") || "",
      };
      // Players and coaches fill in different fields, so save only the ones on this form.
      for (const name of ["position", "weight", "weightUnit", "dominant", "organization", "sportsCoached"]) {
        if (formData.has(name)) fields[name] = formData.get(name);
      }
      if (photoDirty) fields.photo = pendingPhoto;

      const submit = profileForm.querySelector('[type="submit"]');
      submit.disabled = true;
      profileMessage.textContent = "Saving…";
      profileMessage.className = "form-message";
      try {
        await saveAccount((data) => ({ selectedSport: fields.sport, profile: { ...data.profile, ...fields } }));
        baseline = JSON.stringify([...new FormData(profileForm)]);
        photoDirty = false;
        profileMessage.textContent = "";
        dirty();
        showToast("Profile saved");
      } catch (error) {
        profileMessage.textContent = error.message;
        profileMessage.className = "form-message error";
      } finally {
        submit.disabled = false;
      }
    };

    profileForm.addEventListener("submit", handleSave);
    cleanupFunctions.push(() => profileForm.removeEventListener("submit", handleSave));
  }
}

// ── Team management events ─────────────────────────────────────────

function bindTeamEvents(cleanupFunctions) {
 const app=document.getElementById('app');
 const refresh=()=>renderRoute();
 const click=async event=>{const button=event.target.closest('button');if(!button)return;try{
    if(button.matches('[data-copy-code],#team-code-copy')){await navigator.clipboard.writeText(getState().team?.joinCode||'');showToast('Join code copied.');}
  if(button.id==='team-regenerate'){if(!await confirmDialog({title:'Generate a new code?',message:'The old code will stop working. Current members will stay on your team.',confirmLabel:'Generate code'}))return;button.disabled=true;const {regenerateJoinCode}=await import('./team.js');await regenerateJoinCode(getState());refresh();showToast('New join code is ready.');}
  if(button.dataset.removePlayer){if(!await confirmDialog({title:`Remove ${button.dataset.playerName}?`,message:'They will leave your roster. Their own training history stays with them.',confirmLabel:'Remove player',danger:true}))return;button.disabled=true;const {removePlayer}=await import('./team.js');await removePlayer(getState(),button.dataset.removePlayer);refresh();showToast('Player removed from the team.');}
  if(button.id==='team-leave'){if(!await confirmDialog({title:'Leave this team?',message:'Your coach keeps sessions already shared with this team. Future sessions won’t be shared with this team after you leave.',confirmLabel:'Leave team',danger:true}))return;button.disabled=true;const {leaveTeam}=await import('./team.js');await leaveTeam(getState());refresh();showToast('You left the team.');}
 }catch(error){showToast(error.message||'Couldn’t update the team. Please try again.');}finally{if(button.isConnected)button.disabled=false;}};
 const submit=async event=>{const form=event.target;if(!form.matches('#create-team-form,#join-team-form'))return;event.preventDefault();if(!requireAuth()||!validateForm(form))return;const button=form.querySelector('[type="submit"]');const message=form.querySelector('#team-form-message');const data=new FormData(form);button.disabled=true;message.textContent=form.id==='create-team-form'?'Creating your team…':'Joining your team…';try{const team=await import('./team.js');if(form.id==='create-team-form')await team.createTeam(getState(),{name:data.get('name'),sport:data.get('sport')});else await team.joinTeam(getState(),data.get('code'));refresh();showToast(form.id==='create-team-form'?'Team created. Share your code to invite players.':'You joined the team.');}catch(error){message.textContent=error.message;message.className='form-message error';}finally{if(button.isConnected)button.disabled=false;}};
 let version=0;const lookup=debounce(async input=>{const current=++version;const status=document.getElementById('team-code-hint');if(!status)return;if(input.value.length!==6){status.textContent='Use the six-character code from your coach.';return;}status.textContent='Checking team…';try{const response=await request(`/api/teams/lookup?code=${encodeURIComponent(input.value)}`);if(current===version&&status.isConnected)status.textContent=`Ready to join ${response.team.name}.`;}catch(error){if(current===version&&status.isConnected)status.textContent=error.message;}},400);
 const input=event=>{if(event.target.id==='team-code-input'){event.target.value=event.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);lookup(event.target);}};
 for(const[name,handler]of[['click',click],['submit',submit],['input',input]]){app.addEventListener(name,handler);cleanupFunctions.push(()=>app.removeEventListener(name,handler));}cleanupFunctions.push(()=>{version++;});
}
