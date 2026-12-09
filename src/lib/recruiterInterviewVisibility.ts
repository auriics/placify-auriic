import { Candidate, InterviewRound, InterviewSupportRequest, User } from '../types';
import { parseLocalTimeToDate } from './utils';

const EASTERN_TIME_ZONE = 'America/New_York';

/**
 * Matches a raw recruiter identifier field (UID, username, email, or display_name)
 * against an authenticated CRM user record.
 */
export function matchesRecruiterIdentity(
  rawValue: unknown,
  user: Pick<User, 'id' | 'username' | 'email' | 'display_name'> | null | undefined
): boolean {
  if (!user || rawValue === null || rawValue === undefined || rawValue === '') {
    return false;
  }

  const target = String(rawValue).trim().toLowerCase();
  if (!target) return false;

  if (user.id !== undefined && user.id !== null && target === String(user.id).trim().toLowerCase()) {
    return true;
  }
  if (user.username && target === user.username.trim().toLowerCase()) {
    return true;
  }
  if (user.email && target === user.email.trim().toLowerCase()) {
    return true;
  }
  if (user.display_name && target === user.display_name.trim().toLowerCase()) {
    return true;
  }

  return false;
}

/**
 * Determines whether an interview request should be visible to a recruiter user.
 * Combines direct request ownership (`recruiter_id`, `created_by`) with live candidate assignment
 * (`candidate.assigned_recruiter`), while strictly isolating Aurrum Careers records.
 */
export function isInterviewVisibleToRecruiter(
  req: Pick<InterviewSupportRequest, 'recruiter_id' | 'created_by' | 'candidate_id' | 'crm_brand'>,
  user: User | null | undefined,
  candidate?: Pick<Candidate, 'assigned_recruiter' | 'crm_brand' | 'deleted_at'> | null
): boolean {
  if (!user || user.role !== 'jpc_recruiter') return false;

  if (
    req.crm_brand === 'aurrum' ||
    candidate?.crm_brand === 'aurrum' ||
    String(req.candidate_id || '').startsWith('aur_')
  ) {
    return false;
  }

  if (matchesRecruiterIdentity(req.recruiter_id, user) || matchesRecruiterIdentity(req.created_by, user)) {
    return true;
  }

  if (candidate && !candidate.deleted_at && matchesRecruiterIdentity(candidate.assigned_recruiter, user)) {
    return true;
  }

  return false;
}

/**
 * Returns YYYY-MM-DD in Eastern Time (America/New_York) for any Date instant.
 */
export function getEasternDateForInstant(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: EASTERN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Extracts the canonical YYYY-MM-DD Eastern Time date for an interview round.
 */
export function extractRoundEasternDate(
  round: { booked_slot_time?: string | null; interview_date?: string | null }
): string {
  const raw = (round.booked_slot_time || round.interview_date || '').trim();
  if (!raw) return '';

  // If explicit timezone offset or UTC 'Z' is present, convert that instant into Eastern Time date
  if (/(Z|[+-]\d{2}:\d{2})$/i.test(raw)) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return getEasternDateForInstant(parsed);
    }
  }

  const dateMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return dateMatch ? dateMatch[1] : '';
}

/**
 * Parses an interview round start time into an accurate UTC Date instant,
 * interpreting timezone-less CRM timestamps strictly in America/New_York (EST/EDT).
 */
export function parseRoundEasternStartTime(
  round: { booked_slot_time?: string | null; interview_date?: string | null }
): Date | null {
  const raw = (round.booked_slot_time || round.interview_date || '').trim();
  if (!raw) return null;

  if (raw.includes('T')) {
    if (/(Z|[+-]\d{2}:\d{2})$/i.test(raw)) {
      const explicit = new Date(raw);
      return Number.isNaN(explicit.getTime()) ? null : explicit;
    }
    const easternInstant = parseLocalTimeToDate(raw, EASTERN_TIME_ZONE);
    return Number.isNaN(easternInstant.getTime()) ? null : easternInstant;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const endOfEasternDay = parseLocalTimeToDate(`${raw}T23:59:59`, EASTERN_TIME_ZONE);
    return Number.isNaN(endOfEasternDay.getTime()) ? null : endOfEasternDay;
  }

  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * Returns true if the interview round takes place on the current Eastern Time calendar date.
 */
export function isRoundTodayEastern(
  round: { booked_slot_time?: string | null; interview_date?: string | null },
  now: Date = new Date()
): boolean {
  const roundDate = extractRoundEasternDate(round);
  if (!roundDate) return false;
  return roundDate === getEasternDateForInstant(now);
}

/**
 * Returns true if the interview round's Eastern Time start instant is strictly in the future relative to `now`.
 */
export function isRoundUpcomingEastern(
  round: { booked_slot_time?: string | null; interview_date?: string | null },
  now: Date = new Date()
): boolean {
  const start = parseRoundEasternStartTime(round);
  if (!start) return false;
  return start.getTime() > now.getTime();
}
