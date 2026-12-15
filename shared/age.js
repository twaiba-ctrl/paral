export function indiaToday() {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0,10)
}

export function ageOn(dob, today = indiaToday()) {
  return Number(today.slice(0,4)) - Number(dob.slice(0,4)) - Number(today.slice(5) < dob.slice(5))
}
