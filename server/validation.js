export class ApiError extends Error {
  constructor(status, message, ml) {
    super(message)
    this.status = status
    this.ml = ml
  }
}

export function check(valid, message = 'Check the form values.', ml = 'ഫോമിലെ വിവരങ്ങൾ പരിശോധിക്കുക.', status = 400) {
  if (!valid) throw new ApiError(status, message, ml)
}

export function access(valid) {
  check(valid, 'You don’t have permission for this action.', 'ഈ പ്രവർത്തനത്തിന് അനുമതിയില്ല.', 403)
}

export function found(record) {
  check(record, 'Record not found. Please refresh.', 'വിവരം കണ്ടെത്തിയില്ല. പേജ് പുതുക്കുക.', 404)
  return record
}

export function id(value) {
  if (typeof value === 'string' && /^[1-9][0-9]*$/.test(value)) value = Number(value)
  check(Number.isSafeInteger(value) && value > 0)
  return value
}

export function object(value) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value
}

export function text(value = '', max = 250, min = 0) {
  check(typeof value === 'string' && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))
  const s = value.trim()
  check(s.length >= min, 'Complete all required fields.', 'നിർബന്ധമായ വിവരങ്ങൾ പൂരിപ്പിക്കുക.')
  check(s.length <= max, `Use at most ${max} characters.`, `പരമാവധി ${max} അക്ഷരങ്ങൾ ഉപയോഗിക്കുക.`)
  return s
}

export function oneOf(value, allowed) {
  check(allowed.includes(value), 'Select a valid option.', 'ശരിയായ ഓപ്ഷൻ തിരഞ്ഞെടുക്കുക.')
  return value
}

export function loginName(value) {
  const name = text(value, 50)
  check(name.length >= 2 && !/[\r\n\t]/.test(name), 'Use 2–50 characters for the username or home number.', 'ഉപയോക്തൃനാമത്തിനും വീട്ടുനമ്പറിനും 2 മുതൽ 50 വരെ അക്ഷരങ്ങൾ ഉപയോഗിക്കുക.')
  return name
}

export function key(value) {
  return value.trim().normalize('NFKC').toLowerCase()
}

export function password(value) {
  check(typeof value === 'string' && value.trim().length >= 4 && value.length <= 128,
    'Use 4–128 characters for the password.', 'പാസ്‌വേഡിന് 4 മുതൽ 128 വരെ അക്ഷരങ്ങൾ ഉപയോഗിക്കുക.')
  return value
}

export function date(value) {
  check(typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value,
    'Enter a valid date.', 'ശരിയായ തീയതി നൽകുക.')
  return value
}

export function time(value) {
  check(typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
    'Enter a valid time.', 'ശരിയായ സമയം നൽകുക.')
  return value
}
