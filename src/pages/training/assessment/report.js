import { SKILLS, BEHAVIOURS, DIRECTIONS, TARGET_LEVELS, LEVEL_NAMES } from './data.js'
import {
  getAIReadiness, getArchetype, getCalibration, getCriticalGap, getRationale, getReadinessScore,
} from './scoring.js'

// Turns a finished quiz into the private Markdown report kept in Winnie's Drive, and into the
// smaller set of answers a share link may show.

const BEHAVIOUR_LEVELS = { developing: 'Developing', practising: 'Practising', consistent: 'Consistent' }
const CALIBRATION = {
  calibrated: 'Ratings match experience',
  under: 'May be under-rating themselves',
  over: 'Some ratings may be aspirational',
}

const skillLevel = (level) => LEVEL_NAMES[level] || 'Not rated'
const bullets = (names) => (names.length ? names.map((n) => `- ${n}`).join('\n') : 'None selected')
const namesOf = (ids, items) => (ids || []).map((id) => items.find((x) => x.id === id)?.name).filter(Boolean)

function vietnamTime(ms) {
  // The Swedish locale writes dates as 2026-12-24 09:35.
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
  }).format(ms)
}

export function buildSharePayload(state) {
  const { name, experience, target, skills, behaviours, directions, deprioritised, completedAt } = state
  return { name, experience, target, skills, behaviours, directions, deprioritised, completedAt }
}

export function buildReportMarkdown(state) {
  const targetValue = TARGET_LEVELS[state.target] || 2
  const targetName = skillLevel(Math.round(targetValue))
  const biggest = getCriticalGap(state)

  const skillRows = SKILLS.map((s) => {
    const gap = targetValue - (state.skills[s.id] || 0)
    return `| ${s.name} | ${skillLevel(state.skills[s.id])} | ${targetName} | ${gap > 0 ? `+${gap.toFixed(1)}` : 'At target'} |`
  })
  const behaviourRows = BEHAVIOURS.map((b) =>
    `| ${b.name} | ${BEHAVIOUR_LEVELS[state.behaviours[b.id]] || 'Not rated'} |`)
  const notes = [...SKILLS, ...BEHAVIOURS]
    .map((x) => ({ name: x.name, note: (state.notes[x.id] || '').trim() }))
    .filter((x) => x.note)
    .map((x) => `### ${x.name}\n\n${x.note.split(/\r\n|\r|\n/).map((line) => `> ${line}`).join('\n')}`)

  return [
    `# Self-assessment: ${state.name.replace(/\s+/g, ' ').trim()}`,
    [
      `- Email: ${state.email}`,
      `- Experience: ${state.experience}`,
      `- Target: ${state.target}`,
      `- Completed: ${vietnamTime(state.completedAt)} (Vietnam time)`,
      `- Archetype: ${getArchetype(state).name}`,
      `- Readiness: ${getReadinessScore(state)}%`,
      `- AI readiness: ${getAIReadiness(state).label}`,
      `- Rating calibration: ${CALIBRATION[getCalibration(state)]}`,
    ].join('\n'),
    `## Directions\n\n${bullets(namesOf(state.directions, DIRECTIONS))}`,
    `## Core skills\n\n| Skill | Self | Target | Gap |\n|---|---|---|---|\n${skillRows.join('\n')}`,
    `## Operating behaviours\n\n| Behaviour | Level |\n|---|---|\n${behaviourRows.join('\n')}`,
    `## Biggest gap\n\n${biggest ? `**${biggest.skill.name}**: ${getRationale(biggest.skill.id)}` : 'No gaps to the target level'}`,
    `## Deprioritised skills\n\n${bullets(namesOf(state.deprioritised, SKILLS))}`,
    `## Notes\n\n${notes.length ? notes.join('\n\n') : 'No notes'}`,
  ].join('\n\n') + '\n'
}

// Browsers refuse keepalive requests that total over 64 KB, and the save may still be in flight
// (engine.js lets it use up to 20,000 bytes).
const EMAIL_REPORT_BYTES = 40000

function cutForEmail(md) {
  const bytes = new TextEncoder().encode(md)
  if (bytes.length <= EMAIL_REPORT_BYTES) return md
  // stream: true drops a letter that was cut in half
  const kept = new TextDecoder().decode(bytes.subarray(0, EMAIL_REPORT_BYTES), { stream: true })
  return `${kept}\n\n[Report cut here: too long for email]`
}

// The "completed" email. Without a link the report was not saved, so the email carries it instead.
export function completionEmail(state, link) {
  const fields = {
    archetype: getArchetype(state).name,
    readiness_score: `${getReadinessScore(state)}%`,
    directions: namesOf(state.directions, DIRECTIONS).join(', '),
    results_link: link || '(link unavailable: report store failed)',
  }
  if (link) return { subject: 'Self-assessment completed', fields }
  fields.report_md = cutForEmail(buildReportMarkdown(state))
  return { subject: 'Self-assessment completed (REPORT NOT SAVED)', fields }
}

// Saves the report, then sends one email. If the page closes first, the email goes out at once
// with the report inside, since nothing is left running to find out whether the save worked.
export async function saveThenEmail(state, { save, linkTo, email, page }) {
  let sent = false
  const send = (link) => {
    if (sent) return
    sent = true
    const { subject, fields } = completionEmail(state, link)
    email(subject, fields)
  }
  const onLeave = () => send(null)
  page.addEventListener('pagehide', onLeave)
  const code = await save(state)
  page.removeEventListener('pagehide', onLeave)
  send(code && linkTo(code))
  return code
}
