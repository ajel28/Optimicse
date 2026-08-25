const authTabs = document.querySelectorAll('.auth-tab');
const authForm = document.querySelector('#login-form');
const authTitle = document.querySelector('#auth-title');
const authDescription = document.querySelector('#auth-description');
const submitLabel = document.querySelector('#submit-label');
const passwordInput = document.querySelector('#auth-password');
const googleButton = document.querySelector('#google-button');
const authMessage = document.querySelector('#auth-message');

let authMode = 'login';

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === 'signup';
  authTitle.textContent = isSignup ? 'Start your edge.' : 'Welcome back.';
  authDescription.textContent = isSignup ? 'Create an account and make your training count.' : 'Log in to pick up where you left off.';
  submitLabel.textContent = isSignup ? 'Create account' : 'Log in';
  passwordInput.setAttribute('autocomplete', isSignup ? 'new-password' : 'current-password');
  authMessage.textContent = '';

  authTabs.forEach((tab) => {
    const isActive = tab.dataset.mode === mode;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });
}

authTabs.forEach((tab) => {
  tab.addEventListener('click', () => setAuthMode(tab.dataset.mode));
});

googleButton.addEventListener('click', () => {
  authMessage.textContent = 'Google sign-in needs an OAuth client ID connected to this app.';
});

authForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const formData = new FormData(authForm);
  const email = formData.get('email');
  const password = formData.get('password');
  const accounts = JSON.parse(localStorage.getItem('optimicse-accounts') || '{}');

  if (authMode === 'signup') {
    if (accounts[email]) {
      authMessage.textContent = 'An account with this email already exists.';
      return;
    }
    accounts[email] = { password };
    localStorage.setItem('optimicse-accounts', JSON.stringify(accounts));
    authMessage.textContent = 'Account created. You are ready to train.';
  } else if (!accounts[email] || accounts[email].password !== password) {
    authMessage.textContent = 'Email or password not recognized. Try creating an account.';
    return;
  } else {
    authMessage.textContent = 'You are logged in. Welcome back.';
  }

  authForm.reset();
});
