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
import { getEasternDate } from './utils';

export const PRATIK_SHAH_USER_ID = 'TT5LnBooArQdm58r7TNledXSyf42';
export const PRATIK_SHAH_EMAIL = 'pratik.shah@auriic.co';
export const PRATIK_SHAH_USERNAME = 'pratik.shah';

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
 * Builds the complete Profile Progress Data List exclusively for Pratik Shah's assigned candidates.
 * Returns an empty array for any other user as a defense-in-depth safeguard.
 */
export function buildPratikProfileProgressRecords(
  params: BuildPratikProfileProgressParams
): ProfileProgressRecord[] {
  const {
    user,
    todayStr = getEasternDate(),
  } = params;

  const candidates = Array.isArray(params.candidates) ? params.candidates : [];
  const allUsers = Array.isArray(params.allUsers) ? params.allUsers : [];
  const applications = Array.isArray(params.applications) ? params.applications : [];
  const followUps = Array.isArray(params.followUps) ? params.followUps : [];
  const resumeRequests = Array.isArray(params.resumeRequests) ? params.resumeRequests : [];
  const interviews = Array.isArray(params.interviews) ? params.interviews : [];
  const targetRequests = Array.isArray(params.targetRequests) ? params.targetRequests : [];

  if (!isPratikShahUser(user)) {
    return [];
  }

  const assignedCandidates = candidates.filter((c) => isProfileAssignedToPratikShah(c, user));
  if (assignedCandidates.length === 0) {
    return [];
  }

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
  const appStatsByCandidate = new Map<string, { today: number; month: number }>();
  for (let i = 0; i < applications.length; i++) {
    const app = applications[i];
    if (!app.candidate_id || !assignedIds.has(app.candidate_id) || (app as any).crm_brand === 'aurrum') {
      continue;
    }
    const bucket = appStatsByCandidate.get(app.candidate_id) || { today: 0, month: 0 };
    bucket.month += 1;
    if (app.applied_at === todayStr) {
      bucket.today += 1;
    }
    appStatsByCandidate.set(app.candidate_id, bucket);
  }

  // Pre-index follow-ups in O(F)
  const followUpByCandidate = new Map<
    string,
    { pending: number; overdue: number; nextFollowUp: { date: string; note: string } | null }
  >();
  for (let i = 0; i < followUps.length; i++) {
    const f = followUps[i];
    if (!f.candidate_id || !assignedIds.has(f.candidate_id) || f.done) {
      continue;
    }
    const bucket = followUpByCandidate.get(f.candidate_id) || {
      pending: 0,
      overdue: 0,
      nextFollowUp: null,
    };
    bucket.pending += 1;
    const fDate = typeof f.followup_date === 'string' ? f.followup_date.trim() : '';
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
    followUpByCandidate.set(f.candidate_id, bucket);
  }

  // Pre-index resume change requests in O(R)
  const resumeByCandidate = new Map<string, { pending: number; total: number }>();
  for (let i = 0; i < resumeRequests.length; i++) {
    const req = resumeRequests[i];
    if (!req.candidate_id || !assignedIds.has(req.candidate_id)) {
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
      pendingTargetCandidateIds.add(req.candidate_id);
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
    const appStat = appStatsByCandidate.get(candidate.id) || { today: 0, month: 0 };
    const dailyTargetPercent = dailyTarget > 0 ? Math.min(100, Math.round((appStat.today / dailyTarget) * 100)) : 0;

    const followStat = followUpByCandidate.get(candidate.id) || {
      pending: 0,
      overdue: 0,
      nextFollowUp: null,
    };
    const resumeStat = resumeByCandidate.get(candidate.id) || { pending: 0, total: 0 };
    const discussionStat = discussionsByCandidate.get(candidate.id);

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
      hasPendingTargetRequest: pendingTargetCandidateIds.has(candidate.id),
      hasPortalAccess: portalCandidateIds.has(candidate.id) || Boolean(candidate.temp_portal_password),
      assignedTeam: {
        cs: resolveUserDisplayName(usersById, candidate.assigned_cs),
        marketingLeader: resolveUserDisplayName(usersById, candidate.assigned_marketing_leader),
        recruiter: resolveUserDisplayName(usersById, candidate.assigned_recruiter),
        resume: resolveUserDisplayName(usersById, candidate.assigned_resume),
        leadGen: resolveUserDisplayName(usersById, candidate.lead_generated_by),
      },
    };
  });

  return records.sort((a, b) => {
    const timeA = parseTimestampMs(a.candidate.updated_at || a.candidate.created_at);
    const timeB = parseTimestampMs(b.candidate.updated_at || b.candidate.created_at);
    return timeB - timeA;
  });
}
