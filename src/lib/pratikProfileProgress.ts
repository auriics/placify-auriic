import {
  Application,
  Candidate,
  CandidateFlags,
  FollowUp,
  InterviewSupportRequest,
  ResumeChangeRequest,
  Stage,
  TargetReductionRequest,
  User,
} from '../types';
import { STAGES } from '../constants';
import {
  formatSanitizedInterviewStatus,
  isCompletedStageDisabled,
  isOfferStageDisabled,
} from './featureFlags';
import { canUserAccessCandidate, canViewProfileProgressList } from './permissions';
import { getEasternDate } from './utils';

export const PRATIK_SHAH_USER_ID = 'TT5LnBooArQdm58r7TNledXSyf42';
export const PRATIK_SHAH_EMAIL = 'pratik.shah@auriic.co';
export const PRATIK_SHAH_USERNAME = 'pratik.shah';

export type PratikDateFilterPreset =
  | 'all'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'custom';

export interface PratikDateRange {
  startDate: string;
  endDate: string;
  label: string;
}

export interface OnboardingMilestoneDefinition {
  key: keyof CandidateFlags;
  label: string;
  group: string;
}

export const ONBOARDING_MILESTONES: OnboardingMilestoneDefinition[] = [
  { key: 'agreement_sent', label: 'Agreement Sent', group: 'CS Team' },
  { key: 'agreement_signed', label: 'Agreement Signed', group: 'CS Team' },
  { key: 'qc_checklist_done', label: 'QC Checklist Done', group: 'CS Team' },
  { key: 'marketing_strategy_done', label: 'Marketing Strategy Done', group: 'Marketing Leader' },
  { key: 'resume_briefing_call_done', label: 'Resume Briefing Call Done', group: 'Resume Team' },
  { key: 'resume_approved', label: 'TL Approved Resume', group: 'Resume Team' },
  { key: 'candidate_resume_approved', label: 'Candidate Approved Resume', group: 'Resume Team' },
  { key: 'marketing_email_created', label: 'Marketing Email Created', group: 'System Admin' },
  { key: 'two_step_verification', label: '2-Step Verification', group: 'System Admin' },
  { key: 'linkedin_optimized', label: 'LinkedIn Optimized', group: 'Marketing Team' },
];

export const STAGE_ORDER: Stage[] = [
  'lead_generation',
  'sales',
  'cs_qc',
  'marketing_leader',
  'cs_strategy_check',
  'resume_team',
  'cs_assign_recruiter',
  'recruiter',
  'sys_admin',
  'marketing_active',
  'interviewing',
  'application_tracking',
  'offer',
  'completed',
];

export type ProfileLifecycleCategory = 'active' | 'marketing' | 'completed' | 'inactive' | 'backout';

export interface ProfileMilestoneItem extends OnboardingMilestoneDefinition {
  done: boolean;
}

export interface ProfileProgressRecord {
  candidate: Candidate;
  stageKey: Stage | string;
  stageLabel: string;
  stageColor: string;
  stageStepIndex: number | null;
  lifecycleCategory: ProfileLifecycleCategory;
  milestones: ProfileMilestoneItem[];
  completedMilestones: number;
  totalMilestones: number;
  milestonePercent: number;
  isFullyOnboarded: boolean;
  profilesCount: number;
  dailyTarget: number;
  todayApps: number;
  monthApps: number;
  periodApps: number;
  hasActivityInPeriod: boolean;
  dailyTargetPercent: number;
  pendingFollowUpsCount: number;
  overdueFollowUpsCount: number;
  nextFollowUp: { date: string; note: string } | null;
  pendingResumeRequestsCount: number;
  totalResumeRequestsCount: number;
  hasResumeFile: boolean;
  resumeVersionsCount: number;
  hasAgreementFile: boolean;
  discussionsCount: number;
  latestDiscussionStatus: string | null;
  latestDiscussionCompany: string | null;
  hasPendingTargetRequest: boolean;
  hasPortalAccess: boolean;
  assignedTeam: {
    sales: string;
    cs: string;
    marketingLeader: string;
    recruiter: string;
    resume: string;
    leadGen: string;
  };
}

export interface BuildPratikProfileProgressParams {
  user: User | null | undefined;
  candidates: Candidate[];
  allUsers: User[];
  applications: Application[];
  followUps: FollowUp[];
  resumeRequests: ResumeChangeRequest[];
  interviews: InterviewSupportRequest[];
  targetRequests: TargetReductionRequest[];
  todayStr?: string;
  dateRange?: PratikDateRange | null;
}

export interface BuildHigherAuthorityProfileProgressParams extends BuildPratikProfileProgressParams {
  salesRepId?: string;
}

/**
 * Safely parses ISO strings, epoch numbers, Date instances, or Firestore Timestamp-like
 * objects into epoch milliseconds (`0` when missing or invalid).
 */
export function parseTimestampMs(val: unknown): number {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (val instanceof Date) {
    const ms = val.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof val === 'object') {
    const maybeTs = val as { toDate?: () => Date; seconds?: number; nanoseconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      try {
        const d = maybeTs.toDate();
        const ms = d instanceof Date ? d.getTime() : NaN;
        return Number.isFinite(ms) ? ms : 0;
      } catch {
        return 0;
      }
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      const nanos = typeof maybeTs.nanoseconds === 'number' && Number.isFinite(maybeTs.nanoseconds)
        ? maybeTs.nanoseconds
        : 0;
      return maybeTs.seconds * 1000 + Math.floor(nanos / 1_000_000);
    }
    return 0;
  }
  const ms = new Date(String(val)).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

const EASTERN_YMD_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const HUMAN_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'long',
  year: 'numeric',
});

/**
 * Normalizes a date string, epoch number, Date, or Firestore Timestamp-like value
 * into an Eastern-time `YYYY-MM-DD` string, or `null` when invalid/missing.
 */
export function toEasternDateString(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
  }
  const ms = parseTimestampMs(val);
  if (!ms) return null;
  try {
    return EASTERN_YMD_FORMATTER.format(new Date(ms));
  } catch {
    return null;
  }
}

/**
 * Checks whether a `YYYY-MM-DD` string falls inclusively inside an active date range.
 */
export function isDateInRange(
  dateStr: string | null | undefined,
  range: PratikDateRange | null | undefined
): boolean {
  if (!range) return true;
  if (!dateStr) return false;
  return dateStr >= range.startDate && dateStr <= range.endDate;
}

function parseValidYmd(raw: string | undefined, fallback: string): string {
  const candidate = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(candidate)) {
    const [y, m, d] = candidate.split('-').map(Number);
    const probe = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    if (
      probe.getUTCFullYear() === y &&
      probe.getUTCMonth() === m - 1 &&
      probe.getUTCDate() === d
    ) {
      return candidate;
    }
  }
  return fallback;
}

function formatUtcYmd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatHumanYmd(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return HUMAN_DATE_FORMATTER.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

/**
 * Computes an inclusive Eastern-timezone date range (`YYYY-MM-DD`) and display label
 * for Daily, Weekly (Mon–Sun), Monthly, Yearly, or Custom filters. Returns `null` for `all`.
 */
export function computePratikDateRange(
  preset: PratikDateFilterPreset,
  anchorDate: string,
  customStart?: string,
  customEnd?: string
): PratikDateRange | null {
  if (preset === 'all') return null;

  const fallback = getEasternDate();
  const anchor = parseValidYmd(anchorDate, fallback);
  const [year, month, day] = anchor.split('-').map(Number);

  if (preset === 'daily') {
    return {
      startDate: anchor,
      endDate: anchor,
      label: formatHumanYmd(anchor),
    };
  }

  if (preset === 'weekly') {
    const anchorUtc = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    const mondayOffset = (anchorUtc.getUTCDay() + 6) % 7; // Mon=0 ... Sun=6
    const startUtc = new Date(anchorUtc);
    startUtc.setUTCDate(startUtc.getUTCDate() - mondayOffset);
    const endUtc = new Date(startUtc);
    endUtc.setUTCDate(endUtc.getUTCDate() + 6);
    const startDate = formatUtcYmd(startUtc);
    const endDate = formatUtcYmd(endUtc);
    return {
      startDate,
      endDate,
      label: `${formatHumanYmd(startDate)} – ${formatHumanYmd(endDate)}`,
    };
  }

  if (preset === 'monthly') {
    const monthStr = String(month).padStart(2, '0');
    const lastDay = new Date(Date.UTC(year, month, 0, 12, 0, 0)).getUTCDate();
    const startDate = `${year}-${monthStr}-01`;
    const endDate = `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
    const label = MONTH_YEAR_FORMATTER.format(new Date(Date.UTC(year, month - 1, 1, 12, 0, 0)));
    return { startDate, endDate, label };
  }

  if (preset === 'yearly') {
    return {
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      label: `Year ${year}`,
    };
  }

  // Custom date range (auto-orders if start > end)
  const rawStart = parseValidYmd(customStart, anchor);
  const rawEnd = parseValidYmd(customEnd, rawStart);
  const [startDate, endDate] = rawStart <= rawEnd ? [rawStart, rawEnd] : [rawEnd, rawStart];
  return {
    startDate,
    endDate,
    label: startDate === endDate ? formatHumanYmd(startDate) : `${formatHumanYmd(startDate)} – ${formatHumanYmd(endDate)}`,
  };
}

/**
 * Navigates the calendar anchor date forward or backward by one Daily/Weekly/Monthly/Yearly unit.
 */
export function shiftAnchorDate(
  preset: PratikDateFilterPreset,
  anchorDate: string,
  direction: -1 | 1
): string {
  const anchor = parseValidYmd(anchorDate, getEasternDate());
  const [year, month, day] = anchor.split('-').map(Number);

  if (preset === 'daily') {
    const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    d.setUTCDate(d.getUTCDate() + direction);
    return formatUtcYmd(d);
  }

  if (preset === 'weekly') {
    const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    d.setUTCDate(d.getUTCDate() + 7 * direction);
    return formatUtcYmd(d);
  }

  if (preset === 'monthly') {
    const targetMonthIndex = month - 1 + direction;
    const targetYear = year + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const maxDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0, 12, 0, 0)).getUTCDate();
    return formatUtcYmd(new Date(Date.UTC(targetYear, normalizedMonth, Math.min(day, maxDay), 12, 0, 0)));
  }

  if (preset === 'yearly') {
    const targetYear = year + direction;
    const maxDay = new Date(Date.UTC(targetYear, month, 0, 12, 0, 0)).getUTCDate();
    return formatUtcYmd(new Date(Date.UTC(targetYear, month - 1, Math.min(day, maxDay), 12, 0, 0)));
  }

  return anchor;
}

/**
 * Strictly identifies whether the authenticated CRM user is Pratik Shah.
 */
export function isPratikShahUser(
  user?: Pick<User, 'id' | 'email' | 'username' | 'deleted_at'> | null
): boolean {
  if (!user || Boolean(user.deleted_at)) return false;
  const userId = String(user.id ?? '').trim();
  const email = (user.email || '').trim().toLowerCase();
  const username = (user.username || '').trim().toLowerCase();

  return (
    userId === PRATIK_SHAH_USER_ID ||
    email === PRATIK_SHAH_EMAIL ||
    username === PRATIK_SHAH_USERNAME
  );
}

/**
 * Strictly verifies that a candidate profile is active, belongs to Auriic CRM,
 * and is currently assigned to Pratik Shah (`assigned_sales`).
 */
export function isProfileAssignedToPratikShah(
  candidate?: Candidate | null,
  user?: User | null
): boolean {
  if (!candidate || Boolean(candidate.deleted_at) || candidate.crm_brand === 'aurrum') {
    return false;
  }
  if (!candidate.assigned_sales) {
    return false;
  }

  const normalizedSales = String(candidate.assigned_sales).trim().toLowerCase();
  const validIdentifiers = new Set<string>([
    PRATIK_SHAH_USER_ID.toLowerCase(),
    PRATIK_SHAH_EMAIL,
    PRATIK_SHAH_USERNAME,
    'pratik shah',
  ]);

  if (user && isPratikShahUser(user) && user.id !== undefined && user.id !== null) {
    const authId = String(user.id).trim().toLowerCase();
    if (authId) validIdentifiers.add(authId);
  }

  return validIdentifiers.has(normalizedSales);
}

/**
 * Resolves stage label and accent color while honoring active feature flags.
 */
export function getDisplayStageInfo(stage: Stage | string): { label: string; color: string } {
  if (stage === 'offer' && isOfferStageDisabled()) {
    return { label: 'Under Review', color: '#8B5CF6' };
  }
  if (stage === 'completed' && isCompletedStageDisabled()) {
    return { label: 'Placed', color: '#10B981' };
  }
  const meta = STAGES[stage as Stage];
  return {
    label: meta?.label || String(stage || 'Unknown'),
    color: meta?.color || '#94a3b8',
  };
}

function getLifecycleCategory(stage: Stage | string): ProfileLifecycleCategory {
  if (stage === 'completed') return 'completed';
  if (stage === 'backout') return 'backout';
  if (stage === 'marketing_inactive' || stage === 'not_interested' || stage === 'not_eligible') {
    return 'inactive';
  }
  if (stage === 'marketing_active' || stage === 'interviewing' || stage === 'application_tracking') {
    return 'marketing';
  }
  return 'active';
}

function resolveUserDisplayName(
  usersById: Map<string, User>,
  rawId: string | number | null | undefined
): string {
  if (rawId === null || rawId === undefined || rawId === '') return 'Unassigned';
  const key = String(rawId).trim();
  if (!key) return 'Unassigned';
  const matched = usersById.get(key);
  return matched?.display_name || matched?.username || key;
}

/**
 * Shared computation that builds Profile Progress records for an authorized subset of candidates.
 */
function computeProfileProgressRecords(
  assignedCandidates: Candidate[],
  params: BuildPratikProfileProgressParams
): ProfileProgressRecord[] {
  if (assignedCandidates.length === 0) {
    return [];
  }

  const {
    todayStr = getEasternDate(),
    dateRange = null,
  } = params;

  const allUsers = Array.isArray(params.allUsers) ? params.allUsers : [];
  const applications = Array.isArray(params.applications) ? params.applications : [];
  const followUps = Array.isArray(params.followUps) ? params.followUps : [];
  const resumeRequests = Array.isArray(params.resumeRequests) ? params.resumeRequests : [];
  const interviews = Array.isArray(params.interviews) ? params.interviews : [];
  const targetRequests = Array.isArray(params.targetRequests) ? params.targetRequests : [];

  const assignedIds = new Set(assignedCandidates.map((c) => c.id));

  // Pre-index users and candidate portal accounts in O(U)
  const usersById = new Map<string, User>();
  const portalCandidateIds = new Set<string>();
  for (let i = 0; i < allUsers.length; i++) {
    const u = allUsers[i];
    if (u.id !== undefined && u.id !== null) {
      usersById.set(String(u.id).trim(), u);
    }
    if (u.candidate_id && !u.deleted_at) {
      portalCandidateIds.add(String(u.candidate_id));
    }
  }

  // Pre-index applications in O(A)
  const appStatsByCandidate = new Map<string, { today: number; month: number; period: number }>();
  for (let i = 0; i < applications.length; i++) {
    const app = applications[i];
    if (!app.candidate_id || !assignedIds.has(app.candidate_id) || (app as any).crm_brand === 'aurrum') {
      continue;
    }
    const bucket = appStatsByCandidate.get(app.candidate_id) || { today: 0, month: 0, period: 0 };
    const appliedDate = toEasternDateString(app.applied_at || app.created_at);
    bucket.month += 1;
    if (appliedDate === todayStr) {
      bucket.today += 1;
    }
    if (dateRange && isDateInRange(appliedDate, dateRange)) {
      bucket.period += 1;
    }
    appStatsByCandidate.set(app.candidate_id, bucket);
  }

  // Pre-index follow-ups in O(F)
  const followUpByCandidate = new Map<
    string,
    { pending: number; overdue: number; hasAnyInPeriod: boolean; nextFollowUp: { date: string; note: string } | null }
  >();
  for (let i = 0; i < followUps.length; i++) {
    const f = followUps[i];
    if (!f.candidate_id || !assignedIds.has(f.candidate_id)) {
      continue;
    }
    const fDate = typeof f.followup_date === 'string' ? f.followup_date.trim() : '';
    const fEventDate = fDate || toEasternDateString(f.created_at);
    const inPeriod = isDateInRange(fEventDate, dateRange);

    const bucket = followUpByCandidate.get(f.candidate_id) || {
      pending: 0,
      overdue: 0,
      hasAnyInPeriod: false,
      nextFollowUp: null,
    };

    if (inPeriod) {
      bucket.hasAnyInPeriod = true;
    }

    if (!f.done && (!dateRange || inPeriod)) {
      bucket.pending += 1;
      if (fDate.length > 0 && fDate <= todayStr) {
        bucket.overdue += 1;
      }
      if (
        fDate.length > 0 &&
        (!bucket.nextFollowUp || fDate < bucket.nextFollowUp.date)
      ) {
        bucket.nextFollowUp = {
          date: fDate,
          note: f.note || '',
        };
      }
    }

    followUpByCandidate.set(f.candidate_id, bucket);
  }

  // Pre-index resume change requests in O(R)
  const resumeByCandidate = new Map<string, { pending: number; total: number }>();
  for (let i = 0; i < resumeRequests.length; i++) {
    const req = resumeRequests[i];
    if (!req.candidate_id || !assignedIds.has(req.candidate_id)) {
      continue;
    }
    if (dateRange && !isDateInRange(toEasternDateString(req.updated_at || req.created_at), dateRange)) {
      continue;
    }
    const bucket = resumeByCandidate.get(req.candidate_id) || { pending: 0, total: 0 };
    bucket.total += 1;
    if (req.status !== 'completed') {
      bucket.pending += 1;
    }
    resumeByCandidate.set(req.candidate_id, bucket);
  }

  // Pre-index candidate discussions / interviews in O(I)
  const discussionsByCandidate = new Map<
    string,
    { count: number; latestTimestamp: number; latestStatus: string | null; latestCompany: string | null }
  >();
  for (let i = 0; i < interviews.length; i++) {
    const req = interviews[i];
    if (!req.candidate_id || !assignedIds.has(req.candidate_id) || req.crm_brand === 'aurrum') {
      continue;
    }
    if (dateRange && !isDateInRange(toEasternDateString(req.updated_at || req.created_at), dateRange)) {
      continue;
    }
    const bucket = discussionsByCandidate.get(req.candidate_id) || {
      count: 0,
      latestTimestamp: -1,
      latestStatus: null,
      latestCompany: null,
    };
    bucket.count += 1;
    const ts = parseTimestampMs(req.updated_at || req.created_at);
    if (ts >= bucket.latestTimestamp) {
      bucket.latestTimestamp = ts;
      bucket.latestStatus = formatSanitizedInterviewStatus(req.overall_status);
      bucket.latestCompany = req.interview_company_name || null;
    }
    discussionsByCandidate.set(req.candidate_id, bucket);
  }

  // Pre-index pending target reduction requests in O(T)
  const pendingTargetCandidateIds = new Set<string>();
  for (let i = 0; i < targetRequests.length; i++) {
    const req = targetRequests[i];
    if (req.candidate_id && req.status === 'pending' && assignedIds.has(req.candidate_id)) {
      if (!dateRange || isDateInRange(toEasternDateString(req.updated_at || req.created_at), dateRange)) {
        pendingTargetCandidateIds.add(req.candidate_id);
      }
    }
  }

  const records: ProfileProgressRecord[] = assignedCandidates.map((candidate) => {
    const stageKey = candidate.current_stage || 'lead_generation';
    const stageDisplay = getDisplayStageInfo(stageKey);
    const stageOrderIdx = STAGE_ORDER.indexOf(stageKey as Stage);
    const stageStepIndex = stageOrderIdx >= 0 ? stageOrderIdx + 1 : null;
    const lifecycleCategory = getLifecycleCategory(stageKey);

    const flags = candidate.flags || ({} as Partial<CandidateFlags>);
    const milestones: ProfileMilestoneItem[] = ONBOARDING_MILESTONES.map((def) => ({
      ...def,
      done: Boolean(flags[def.key]),
    }));
    const completedMilestones = milestones.reduce((sum, m) => sum + (m.done ? 1 : 0), 0);
    const totalMilestones = milestones.length;
    const milestonePercent = Math.round((completedMilestones / totalMilestones) * 100);

    const rawProfilesCount = Number(candidate.profiles_count);
    const profilesCount =
      Number.isFinite(rawProfilesCount) && rawProfilesCount > 0 ? rawProfilesCount : 1;
    const rawCustomTarget = Number(candidate.custom_daily_target);
    const customTarget =
      Number.isFinite(rawCustomTarget) && rawCustomTarget > 0 ? rawCustomTarget : 40;
    const dailyTarget = profilesCount * customTarget;
    const appStat = appStatsByCandidate.get(candidate.id) || { today: 0, month: 0, period: 0 };
    const dailyTargetPercent = dailyTarget > 0 ? Math.min(100, Math.round((appStat.today / dailyTarget) * 100)) : 0;

    const followStat = followUpByCandidate.get(candidate.id) || {
      pending: 0,
      overdue: 0,
      hasAnyInPeriod: false,
      nextFollowUp: null,
    };
    const resumeStat = resumeByCandidate.get(candidate.id) || { pending: 0, total: 0 };
    const discussionStat = discussionsByCandidate.get(candidate.id);
    const hasPendingTarget = pendingTargetCandidateIds.has(candidate.id);

    const periodApps = dateRange ? appStat.period : appStat.month;
    const hasActivityInPeriod =
      !dateRange ||
      isDateInRange(toEasternDateString(candidate.created_at), dateRange) ||
      isDateInRange(toEasternDateString(candidate.updated_at), dateRange) ||
      periodApps > 0 ||
      followStat.hasAnyInPeriod ||
      resumeStat.total > 0 ||
      (discussionStat?.count || 0) > 0 ||
      hasPendingTarget;

    const resumeVersionsCount = Array.isArray(candidate.resume_versions)
      ? candidate.resume_versions.length
      : 0;
    const hasResumeFile = Boolean(
      candidate.resume_url || candidate.resume_filename || candidate.resume_base64 || resumeVersionsCount > 0
    );
    const hasAgreementFile = Boolean(
      candidate.agreement_url || candidate.agreement_filename || candidate.agreement_base64
    );

    return {
      candidate,
      stageKey,
      stageLabel: stageDisplay.label,
      stageColor: stageDisplay.color,
      stageStepIndex,
      lifecycleCategory,
      milestones,
      completedMilestones,
      totalMilestones,
      milestonePercent,
      isFullyOnboarded: completedMilestones === totalMilestones,
      profilesCount,
      dailyTarget,
      todayApps: appStat.today,
      monthApps: appStat.month,
      periodApps,
      hasActivityInPeriod,
      dailyTargetPercent,
      pendingFollowUpsCount: followStat.pending,
      overdueFollowUpsCount: followStat.overdue,
      nextFollowUp: followStat.nextFollowUp,
      pendingResumeRequestsCount: resumeStat.pending,
      totalResumeRequestsCount: resumeStat.total,
      hasResumeFile,
      resumeVersionsCount,
      hasAgreementFile,
      discussionsCount: discussionStat?.count || 0,
      latestDiscussionStatus: discussionStat?.latestStatus || null,
      latestDiscussionCompany: discussionStat?.latestCompany || null,
      hasPendingTargetRequest: hasPendingTarget,
      hasPortalAccess: portalCandidateIds.has(candidate.id) || Boolean(candidate.temp_portal_password),
      assignedTeam: {
        sales: resolveUserDisplayName(usersById, candidate.assigned_sales),
        cs: resolveUserDisplayName(usersById, candidate.assigned_cs),
        marketingLeader: resolveUserDisplayName(usersById, candidate.assigned_marketing_leader),
        recruiter: resolveUserDisplayName(usersById, candidate.assigned_recruiter),
        resume: resolveUserDisplayName(usersById, candidate.assigned_resume),
        leadGen: resolveUserDisplayName(usersById, candidate.lead_generated_by),
      },
    };
  });

  const visibleRecords = dateRange
    ? records.filter((r) => r.hasActivityInPeriod)
    : records;

  return visibleRecords.sort((a, b) => {
    const timeA = parseTimestampMs(a.candidate.updated_at || a.candidate.created_at);
    const timeB = parseTimestampMs(b.candidate.updated_at || b.candidate.created_at);
    return timeB - timeA;
  });
}

/**
 * Builds the complete Profile Progress Data List exclusively for Pratik Shah's assigned candidates.
 * Returns an empty array for any other user as a defense-in-depth safeguard.
 */
export function buildPratikProfileProgressRecords(
  params: BuildPratikProfileProgressParams
): ProfileProgressRecord[] {
  if (!isPratikShahUser(params.user)) {
    return [];
  }

  const candidates = Array.isArray(params.candidates) ? params.candidates : [];
  const assignedCandidates = candidates.filter((c) => isProfileAssignedToPratikShah(c, params.user));
  return computeProfileProgressRecords(assignedCandidates, params);
}

/**
 * Builds the Profile Progress Data List across team members for higher-authority oversight
 * (Administrator, SysAdmin, Manager, CS Head). Returns an empty array for lower-level users.
 */
export function buildHigherAuthorityProfileProgressRecords(
  params: BuildHigherAuthorityProfileProgressParams
): ProfileProgressRecord[] {
  if (!canViewProfileProgressList(params.user)) {
    return [];
  }

  const candidates = Array.isArray(params.candidates) ? params.candidates : [];
  const allUsers = Array.isArray(params.allUsers) ? params.allUsers : [];
  const salesFilter = params.salesRepId ? String(params.salesRepId).trim() : 'all';

  const scopedCandidates = candidates.filter((c) => {
    if (!c || Boolean(c.deleted_at) || c.crm_brand === 'aurrum') {
      return false;
    }
    if (!canUserAccessCandidate(c, params.user || null, allUsers)) {
      return false;
    }
    if (salesFilter && salesFilter !== 'all') {
      if (salesFilter === 'unassigned') {
        return !c.assigned_sales || String(c.assigned_sales).trim() === '';
      }
      return String(c.assigned_sales || '').trim() === salesFilter;
    }
    return true;
  });

  return computeProfileProgressRecords(scopedCandidates, params);
}
