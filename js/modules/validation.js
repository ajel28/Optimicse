/**
 * Form Validation Module
 * Provides validation rules and error messaging for all forms
 */

const VALIDATION_RULES = {
  email: {
    validate: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    message: "Please enter a valid email address",
  },
  password: {
    validate: (value) => value.length >= 8,
    message: "Password must be at least 8 characters",
  },
  required: {
    validate: (value) => Boolean(value && String(value).trim()),
    message: "This field is required",
  },
  number: {
    validate: (value) => !value || /^-?\d+\.?\d*$/.test(value),
    message: "Must be a valid number",
  },
  positive: {
    validate: (value) => !value || parseFloat(value) >= 0,
    message: "Must be a positive number",
  },
  date: {
    validate: (value) => !value || !isNaN(Date.parse(value)),
    message: "Please enter a valid date",
  },
  username: {
    validate: (value) => !value || /^[a-zA-Z0-9._-]{3,20}$/.test(value),
    message: "3\u201320 letters, numbers, dots, dashes or underscores",
  },
  joincode: {
    validate: (value) => !value || /^[A-Za-z0-9]{6}$/.test(value),
    message: "Must be a 6-character code",
  },
};

export function validateField(input, rules = []) {
  const value = input.value || "";
  let isValid = true;
  let errorMessage = "";

  for (const rule of rules) {
    const ruleData = VALIDATION_RULES[rule];
    if (ruleData && !ruleData.validate(value)) {
      isValid = false;
      errorMessage = ruleData.message;
      break;
    }
  }

  if(isValid&&value!==""&&input.type==='number'){
    const n=Number(value);if(!Number.isFinite(n)||(input.min!==''&&n<Number(input.min))||(input.max!==''&&n>Number(input.max))){isValid=false;errorMessage=`Use a value${input.min!==''?' from '+input.min:''}${input.max!==''?' up to '+input.max:''}.`;}
  }
  if(isValid&&value&&input.type==='date'&&input.max&&value>input.max){isValid=false;errorMessage='Choose today or an earlier date.';}
  setFieldState(input, isValid, errorMessage);
  return isValid;
}

export function validateForm(form) {
  const inputs = form.querySelectorAll("input[data-validate], textarea[data-validate], select[data-validate]");
  let isFormValid = true;

  inputs.forEach((input) => {
    const rules = input.dataset.validate?.split(",").map((r) => r.trim()) || [];
    if (rules.length > 0) {
      const isValid = validateField(input, rules);
      if (!isValid) {
        isFormValid = false;
      }
    }
  });

  return isFormValid;
}

function setFieldState(input, isValid, errorMessage) {
  const errorElement = input.nextElementSibling;

  input.setAttribute("aria-invalid", String(!isValid));

  if (errorMessage) {
    let errorDisplay = errorElement?.classList.contains("input-error")
      ? errorElement
      : null;

    if (!errorDisplay) {
      errorDisplay = document.createElement("div");
      errorDisplay.className = "input-error";
      input.parentNode.insertBefore(errorDisplay, input.nextSibling);
    }

    const id=input.id||`field-${input.name}`;
    errorDisplay.id=`${id}-error`;
    errorDisplay.setAttribute('role','alert');
    input.setAttribute('aria-describedby',`${id}-error`);
    errorDisplay.textContent = errorMessage;
  } else if (errorElement?.classList.contains("input-error")) {
    errorElement.textContent = "";
  }
}

export function clearFormErrors(form) {
  const errorElements = form.querySelectorAll(".input-error");
  errorElements.forEach((el) => {
    el.textContent = "";
  });

  const inputs = form.querySelectorAll("input, textarea, select");
  inputs.forEach((input) => {
    input.setAttribute("aria-invalid", "false");
  });
}
