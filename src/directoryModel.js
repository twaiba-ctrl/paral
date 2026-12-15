// One field list drives profile cards, filters, printable reports, and CSV templates.
const labels = {
  number: ['Home number', 'വീട്ടുനമ്പർ'],
  name: ['House name', 'വീട്ടുപേര്'],
  address: ['Address', 'വിലാസം'],
  ward: ['Ward', 'വാർഡ്'],
  phone: ['Primary contact', 'പ്രധാന ഫോൺ നമ്പർ'],
  financial: ['Financial status', 'സാമ്പത്തിക സ്ഥിതി'],
  zakat: ['Zakat status', 'സകാത്ത് നില'],
  username: ['Username', 'ഉപയോക്തൃനാമം'],
  count: ['Members', 'അംഗങ്ങൾ'],
  member: ['Full name', 'മുഴുവൻ പേര്'],
  age: ['Age', 'വയസ്സ്'],
  gender: ['Gender', 'ലിംഗം'],
  relation: ['Relation to family head', 'കുടുംബനാഥനുമായുള്ള ബന്ധം'],
  mobile: ['Phone number', 'ഫോൺ നമ്പർ'],
  blood: ['Blood group', 'രക്തഗ്രൂപ്പ്'],
  marital: ['Marital status', 'വൈവാഹിക നില'],
  education: ['School education', 'സ്കൂൾ വിദ്യാഭ്യാസം'],
  islamicEducation: ['Islamic education', 'ഇസ്‌ലാമിക വിദ്യാഭ്യാസം'],
  occupation: ['Occupation', 'തൊഴിൽ'],
  text: ['Text', 'ടെക്സ്റ്റ്'],
  select: ['Dropdown', 'ഡ്രോപ്ഡൗൺ'],
  checkbox: ['Checkbox', 'ചെക്ക്ബോക്സ്'],
}

export const standard = {
  home: ['number', 'name', 'ward', 'phone', 'address', 'financial', 'zakat'],
  member: ['name', 'age', 'gender', 'relation', 'phone', 'blood', 'marital', 'occupation', 'education', 'islamicEducation'],
}
export const choices = {
  gender: [['Male', 'പുരുഷൻ'], ['Female', 'സ്ത്രീ'], ['Other', 'മറ്റുള്ളവ']],
  marital: [['Single', 'അവിവാഹിതർ'], ['Married', 'വിവാഹിതർ'], ['Divorced', 'വിവാഹമോചിതർ'], ['Widowed', 'വിവാഹപങ്കാളി മരിച്ചവർ']],
  blood: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(value => [value, value]),
}
export function label(key, t, target = 'home') {
  const alias = target === 'member' && ({ name: 'member', phone: 'mobile' })[key]
  return t(...labels[alias || key])
}
export const visible = (data, target, key) => !data.settings.removedFields.includes(target + '.' + key)
export const titleFor = (data, home) => (visible(data, 'home', 'name') && home.name) || home.number
export const officeOnly = (target, key) => target === 'home' && ['financial', 'zakat'].includes(key)

export function columns(data, target, t) {
  return [
    ...standard[target].filter(key => visible(data, target, key)).map(key => ({
      key, target, id: target + '.' + key,
      title: label(key, t, target),
      raw: row => row[key] ?? '',
      read(row) {
        const option = choices[key]?.find(([value]) => value === row[key])
        return option ? t(...option) : row[key] ?? ''
      },
    })),
    ...data.fields.filter(field => field.target === target).map(field => ({
      title: field.label, target, id: 'extra.' + field.id,
      raw(row) {
        const value = row.extra?.[field.id]
        return field.type === 'checkbox' ? !!value : value ?? ''
      },
      read(row) {
        const value = this.raw(row)
        return field.type === 'checkbox' ? value ? t('Yes', 'അതെ') : t('No', 'ഇല്ല') : value
      },
    })),
  ]
}

export function directoryModel(data, t) {
  const homes = columns(data, 'home', t)
  const members = columns(data, 'member', t)
  const families = new Map(data.homes.map(h => [h.id, { home: h, people: [] }]))
  for (const person of data.members) families.get(person.homeId)?.people.push(person)
  const entries = [...families.values()]
  const filterOptions = [
    ...homes, ...members,
    { title: label('count', t), target: 'home', id: 'count', raw: h => families.get(h.id).people.length,
      read: h => families.get(h.id).people.length },
  ]

  function filter(filters) {
    const selected = filterOptions.find(c => c.id === filters.key) || filterOptions.find(c => c.key === 'ward') || homes[0]
    const values = new Map()
    const forMember = selected.target === 'member'
    const options = forMember ? data.members : data.homes
    for (const row of options) {
      const key = String(selected.raw(row))
      if (key) values.set(key, selected.read(row))
    }
    const match = selected.id === filters.key ? filters.match : ''
    const search = filters.search.trim().toLowerCase()
    const includes = (row, cols) => !search || cols.some(c => String(c.read(row)).toLowerCase().includes(search))
    const results = []
    for (const {home, people} of entries) {
      if (match && !forMember && String(selected.raw(home)) !== match) continue
      const homeMatch = includes(home, homes) || home.username.toLowerCase().includes(search)
      const matchingMembers = people.filter(person =>
        (!forMember || !match || String(selected.raw(person)) === match) && (homeMatch || includes(person, members)))
      if (matchingMembers.length || (homeMatch && !(forMember && match))) {
        results.push({ home, people, matchingMembers })
      }
    }
    return { selected, values, results, filtered: !!(search || match), memberHit: !!(search || (forMember && match)) }
  }

  function reports(results) {
    const houseInfo = homes.filter(c => ['number', 'name', 'ward'].includes(c.key))
    return [
      {
        name: t('Households', 'വീടുകൾ'),
        title: t('Household directory', 'വീടുകളുടെ പട്ടിക'),
        headers: [...homes.map(c => c.title), label('count', t), label('username', t)],
        template: homes.map(c => c.title),
        rows: results.map(({home, people}) => [...homes.map(c => c.read(home)), people.length, home.username]),
      },
      {
        name: t('Family members', 'കുടുംബാംഗങ്ങൾ'),
        title: t('Family members', 'കുടുംബാംഗങ്ങൾ'),
        headers: [...houseInfo, ...members].map(c => c.title),
        template: [label('number', t), ...members.map(c => c.title)],
        rows: results.flatMap(({home, matchingMembers}) =>
          matchingMembers.map(person => [...houseInfo.map(c => c.read(home)), ...members.map(c => c.read(person))])),
      },
    ]
  }
  return { entries, filterOptions, filter, reports }
}
