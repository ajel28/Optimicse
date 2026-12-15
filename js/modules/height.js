// Heights are stored in centimeters. Preserve the stored precision when only the display unit changes.
export function cmToFtIn(cm) {
  if (!(Number(cm) > 0)) return { ft: '', inch: '' };
  const inches = Math.round(Number(cm) / 2.54);
  return { ft: Math.floor(inches / 12), inch: inches % 12 };
}

export function heightFromFields(unit, cm, feet, inches, previous = '') {
  if (unit === 'cm') {
    if (cm === '') return '';
    const value = Number(cm);
    if (!Number.isFinite(value) || value < 60 || value > 260) throw new Error('Enter a height from 60 to 260 cm.');
    return value;
  }
  if (feet === '' && inches === '') return '';
  const ft = Number(feet), inch = Number(inches);
  if (feet === '' || !Number.isInteger(ft) || !Number.isInteger(inch) || inch < 0 || inch > 11)
    throw new Error('Enter feet and 0 to 11 whole inches.');
  const display = cmToFtIn(previous);
  if (Number(previous) >= 60 && Number(previous) <= 260 && display.ft === ft && display.inch === inch) return Number(previous);
  const value = Math.round((ft * 12 + inch) * 2.54 * 10) / 10;
  return heightFromFields('cm', value);
}
