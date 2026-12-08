import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRATIK_SHAH_EMAIL,
  PRATIK_SHAH_USER_ID,
  PRATIK_SHAH_USERNAME,
  buildPratikProfileProgressRecords,
  computePratikDateRange,
  getDisplayStageInfo,
  isDateInRange,
  isPratikShahUser,
  isProfileAssignedToPratikShah,
  parseTimestampMs,
  shiftAnchorDate,
  toEasternDateString,
} from '../src/lib/pratikProfileProgress';
import {
  Application,
  Candidate,
  CandidateFlags,
  FollowUp,
  InterviewSupportRequest,
  ResumeChangeRequest,
  TargetReductionRequest,
  User,
} from '../src/types';

function makeFlags(overrides: Partial<CandidateFlags> = {}): CandidateFlags {
  return {
    agreement_sent: false,
    agreement_signed: false,
    qc_checklist_done: false,
    resume_approved: false,
    candidate_resume_approved: false,
    marketing_email_created: false,
    two_step_verification: false,
    linkedin_optimized: false,
    marketing_started: false,
    sla_timeout_notified: false,
    marketing_strategy_done: false,
    resume_briefing_call_done: false,
    ...overrides,
  };
}

function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    id: 'cand_default',
    full_name: 'Default Candidate',
    phone: '+1-555-0100',
    email: 'default@example.com',
    whatsapp: '+1-555-0100',
    job_interest: 'Software Engineer',
    domain_interested: 'Full Stack',
    location: 'New York, NY',
    education: 'MS CS',
    degree: 'Master of Science',
    university: 'NYU',
    graduation_year: '2024',
    experience_years: '4',
    current_company: 'Acme Inc',
    current_designation: 'Engineer',
    skills: 'React, TypeScript',
    linkedin_url: '',
    lead_source: 'LinkedIn',
    lead_generated_by: 'lg_1',
    assigned_sales: PRATIK_SHAH_USER_ID,
    assigned_cs: 'cs_1',
    assigned_resume: 'res_1',
    assigned_marketing_leader: 'tl_1',
    assigned_recruiter: 'rec_1',
    assigned_marketing: null,
    package_name: 'Pro Plan',
    package_amount: 2500,
    domain_suggested: 'React / Node',
    notes: 'Initial note',
    current_stage: 'marketing_active',
    flags: makeFlags(),
    deleted_at: null,
    created_at: '2026-08-01T10:00:00.000Z',
    updated_at: '2026-10-01T15:00:00.000Z',
    ...overrides,
  };
}

const PRATIK_USER: User = {
  id: PRATIK_SHAH_USER_ID,
  username: PRATIK_SHAH_USERNAME,
  email: PRATIK_SHAH_EMAIL,
  display_name: 'Pratik Shah',
  role: 'jpc_sales',
  created_at: '2026-04-20T21:29:40.184Z',
};

test('1. isPratikShahUser strictly matches only active Pratik Shah account', () => {
  assert.equal(isPratikShahUser(PRATIK_USER), true);
  assert.equal(
    isPratikShahUser({ id: 'other_id', username: 'other', email: '  PRATIK.SHAH@AURIIC.CO  ' } as User),
    true
  );
  assert.equal(
    isPratikShahUser({ id: 'other_id', username: 'pratik.shah', email: 'x@example.com' } as User),
    true
  );

  // Null / undefined / deleted Pratik
  assert.equal(isPratikShahUser(null), false);
  assert.equal(isPratikShahUser(undefined), false);
  assert.equal(
    isPratikShahUser({ ...PRATIK_USER, deleted_at: '2026-11-01T00:00:00.000Z' }),
    false
  );

  // Other sales reps, admins, CS, recruiters, and another "Pratik Other"
  const nonPratikUsers: User[] = [
    { id: 'vakas_1', username: 'vakas.panja', email: 'vakas.panja@auriic.co', display_name: 'Vakas Panja', role: 'jpc_sales', created_at: '2026-01-01' },
    { id: 'tirth_1', username: 'tirth.bhatt', email: 'tirth.bhatt@auriic.co', display_name: 'Tirth Bhatt', role: 'jpc_sales', created_at: '2026-01-01' },
    { id: 'tanya_1', username: 'tanyabhalla', email: 'tanyabhalla@auriic.co', display_name: 'Tanya Bhalla', role: 'jpc_sales', created_at: '2026-01-01' },
    { id: 'apoorva_1', username: 'apoorva.indrekar', email: 'apoorva.indrekar@auriic.co', display_name: 'Apoorva Indrekar', role: 'jpc_sales', created_at: '2026-01-01' },
    { id: 'admin_1', username: 'yash.pandya', email: 'yash.pandya@auriic.co', display_name: 'Yash Pandya', role: 'jpc_sysadmin', created_at: '2026-01-01' },
    { id: 'mgr_1', username: 'pritesh.chauhan', email: 'pritesh.chauhan@auriic.co', display_name: 'Pritesh chauhan', role: 'jpc_manager', created_at: '2026-01-01' },
    { id: 'cs_1', username: 'care', email: 'care@auriic.co', display_name: 'Faiz Ahmadi', role: 'jpc_cs', created_at: '2026-01-01' },
    { id: 'rec_1', username: 'mohit.panchal', email: 'mohit.panchal@auriic.co', display_name: 'Mohit Panchal', role: 'jpc_recruiter', created_at: '2026-01-01' },
    { id: 'other_pratik', username: 'pratik.other', email: 'pratik.other@auriic.co', display_name: 'Pratik Other', role: 'jpc_sales', created_at: '2026-01-01' },
  ];

  for (const u of nonPratikUsers) {
    assert.equal(isPratikShahUser(u), false, `Expected ${u.display_name} not to match Pratik Shah`);
  }
});

test('2. isProfileAssignedToPratikShah strictly filters assigned_sales and excludes deleted/Aurrum/other reps', () => {
  const pratikCand = makeCandidate({ id: 'cand_p1', assigned_sales: PRATIK_SHAH_USER_ID });
  const leadGenOnlyCand = makeCandidate({
    id: '4rh97oxa1',
    full_name: 'Jillela Prashanth',
    lead_generated_by: PRATIK_SHAH_USER_ID,
    assigned_sales: 'MywAEiiY1NcNxZ17bQoGgMFiW262',
  });
  const unassignedCand = makeCandidate({ id: 'cand_unassigned', assigned_sales: null });
  const deletedCand = makeCandidate({
    id: 'cand_deleted',
    assigned_sales: PRATIK_SHAH_USER_ID,
    deleted_at: '2026-11-01T00:00:00.000Z',
  });
  const aurrumCand = makeCandidate({
    id: 'cand_aurrum',
    assigned_sales: PRATIK_SHAH_USER_ID,
    crm_brand: 'aurrum',
  });

  assert.equal(isProfileAssignedToPratikShah(pratikCand, PRATIK_USER), true);
  assert.equal(isProfileAssignedToPratikShah(leadGenOnlyCand, PRATIK_USER), false);
  assert.equal(isProfileAssignedToPratikShah(unassignedCand, PRATIK_USER), false);
  assert.equal(isProfileAssignedToPratikShah(deletedCand, PRATIK_USER), false);
  assert.equal(isProfileAssignedToPratikShah(aurrumCand, PRATIK_USER), false);
});

test('3. buildPratikProfileProgressRecords returns [] for non-Pratik users and full details for Pratik Shah only', () => {
  const teamUsers: User[] = [
    PRATIK_USER,
    { id: 'cs_1', username: 'care', display_name: 'Faiz Ahmadi', role: 'jpc_cs', created_at: '2026-01-01' },
    { id: 'tl_1', username: 'nikhil.sevak', display_name: 'Nikhil Sevak', role: 'jpc_marketing', created_at: '2026-01-01' },
    { id: 'rec_1', username: 'vansh.patel', display_name: 'Vansh Patel', role: 'jpc_recruiter', created_at: '2026-01-01' },
    { id: 'res_1', username: 'hemant.gokhale', display_name: 'Hemant Gokhale', role: 'jpc_resume', created_at: '2026-01-01' },
    { id: 'lg_1', username: 'khushi.patel', display_name: 'Khushi Patel', role: 'jpc_lead_gen', created_at: '2026-01-01' },
    { id: 'portal_1', username: 'cand_portal', display_name: 'Portal Candidate', role: 'candidate', candidate_id: 'cand_pratik_full', created_at: '2026-01-01' },
  ];

  const candFull = makeCandidate({
    id: 'cand_pratik_full',
    full_name: 'Onboarded Candidate',
    profiles_count: 2,
    custom_daily_target: 40,
    resume_url: 'https://example.com/resume.pdf',
    agreement_url: 'https://example.com/agreement.pdf',
    resume_versions: [{ id: 'v1', url: 'https://example.com/resume.pdf', filename: 'resume.pdf', uploaded_at: '2026-09-01' }],
    flags: makeFlags({
      agreement_sent: true,
      agreement_signed: true,
      qc_checklist_done: true,
      marketing_strategy_done: true,
      resume_briefing_call_done: true,
      resume_approved: true,
      candidate_resume_approved: true,
      marketing_email_created: true,
      two_step_verification: true,
      linkedin_optimized: true,
    }),
    updated_at: '2026-10-10T10:00:00.000Z',
  });

  const candOtherSales = makeCandidate({
    id: 'cand_other_sales',
    full_name: 'Other Rep Candidate',
    assigned_sales: 'vakas_1',
    lead_generated_by: PRATIK_SHAH_USER_ID,
  });

  const applications: Application[] = [
    { id: 'a1', candidate_id: 'cand_pratik_full', recruiter_id: 'rec_1', job_link: 'https://j/1', company_name: 'C1', applied_at: '2026-12-08', created_at: '2026-12-08T10:00:00Z' },
    { id: 'a2', candidate_id: 'cand_pratik_full', recruiter_id: 'rec_1', job_link: 'https://j/2', company_name: 'C2', applied_at: '2026-12-08', created_at: '2026-12-08T11:00:00Z' },
    { id: 'a3', candidate_id: 'cand_pratik_full', recruiter_id: 'rec_1', job_link: 'https://j/3', company_name: 'C3', applied_at: '2026-12-02', created_at: '2026-12-02T11:00:00Z' },
    { id: 'a4', candidate_id: 'cand_other_sales', recruiter_id: 'rec_1', job_link: 'https://j/4', company_name: 'C4', applied_at: '2026-12-08', created_at: '2026-12-08T11:00:00Z' },
  ];

  const followUps: FollowUp[] = [
    { id: 'f1', candidate_id: 'cand_pratik_full', stage: 'marketing_active', created_by: PRATIK_SHAH_USER_ID, followup_date: '2026-12-07', note: 'Call candidate', done: false, created_at: '2026-12-01' },
    { id: 'f2', candidate_id: 'cand_pratik_full', stage: 'marketing_active', created_by: PRATIK_SHAH_USER_ID, followup_date: '2026-12-10', note: 'Second follow up', done: false, created_at: '2026-12-01' },
    { id: 'f3', candidate_id: 'cand_pratik_full', stage: 'marketing_active', created_by: PRATIK_SHAH_USER_ID, followup_date: '2026-12-01', note: 'Completed follow up', done: true, created_at: '2026-11-29' },
  ];

  const resumeRequests: ResumeChangeRequest[] = [
    { id: 'r1', candidate_id: 'cand_pratik_full', recruiter_id: 'rec_1', details: 'Update skills', status: 'pending_resume_team', created_at: '2026-12-05', updated_at: '2026-12-05' },
  ];

  const interviews: InterviewSupportRequest[] = [
    {
      id: 'i1',
      candidate_id: 'cand_pratik_full',
      recruiter_id: 'rec_1',
      cs_id: 'cs_1',
      proxy_user_id: 'proxy_1',
      company_name: 'Stripe',
      interview_company_name: 'Stripe',
      job_title: 'Senior SWE',
      interview_type: 'technical',
      timezone: 'EST',
      notes: '',
      whatsapp_number: '+1-555-0100',
      job_link: 'https://stripe.com/jobs',
      application_link: 'https://stripe.com/apply',
      job_description: '',
      latest_resume_id: 'v1',
      proxy_required: true,
      overall_status: 'proxy_assigned',
      created_by: 'rec_1',
      created_at: '2026-12-05T10:00:00Z',
      updated_at: '2026-12-06T10:00:00Z',
    },
  ];

  const targetRequests: TargetReductionRequest[] = [
    { id: 't1', candidate_id: 'cand_pratik_full', recruiter_id: 'rec_1', requested_target: 25, reason: 'Custom resume focus', status: 'pending', created_at: '2026-12-04', updated_at: '2026-12-04' },
  ];

  const commonParams = {
    candidates: [candFull, candOtherSales],
    allUsers: teamUsers,
    applications,
    followUps,
    resumeRequests,
    interviews,
    targetRequests,
    todayStr: '2026-12-08',
  };

  // Non-Pratik user must always receive empty list
  const nonPratikResult = buildPratikProfileProgressRecords({
    ...commonParams,
    user: teamUsers[1],
  });
  assert.equal(nonPratikResult.length, 0);

  // Pratik user receives only his assigned candidate
  process.env.HIDE_INTERVIEW_PROXY_TERMINOLOGY = 'true';
  const pratikResult = buildPratikProfileProgressRecords({
    ...commonParams,
    user: PRATIK_USER,
  });

  assert.equal(pratikResult.length, 1);
  const rec = pratikResult[0];
  assert.equal(rec.candidate.id, 'cand_pratik_full');
  assert.equal(rec.completedMilestones, 10);
  assert.equal(rec.milestonePercent, 100);
  assert.equal(rec.isFullyOnboarded, true);
  assert.equal(rec.dailyTarget, 80);
  assert.equal(rec.todayApps, 2);
  assert.equal(rec.monthApps, 3);
  assert.equal(rec.pendingFollowUpsCount, 2);
  assert.equal(rec.overdueFollowUpsCount, 1);
  assert.deepEqual(rec.nextFollowUp, { date: '2026-12-07', note: 'Call candidate' });
  assert.equal(rec.pendingResumeRequestsCount, 1);
  assert.equal(rec.totalResumeRequestsCount, 1);
  assert.equal(rec.hasResumeFile, true);
  assert.equal(rec.resumeVersionsCount, 1);
  assert.equal(rec.hasAgreementFile, true);
  assert.equal(rec.discussionsCount, 1);
  assert.equal(rec.latestDiscussionCompany, 'Stripe');
  assert.equal(rec.latestDiscussionStatus, 'Scheduled');
  assert.equal(rec.hasPendingTargetRequest, true);
  assert.equal(rec.hasPortalAccess, true);
  assert.deepEqual(rec.assignedTeam, {
    sales: 'Pratik Shah',
    cs: 'Faiz Ahmadi',
    marketingLeader: 'Nikhil Sevak',
    recruiter: 'Vansh Patel',
    resume: 'Hemant Gokhale',
    leadGen: 'Khushi Patel',
  });
});

test('4. getDisplayStageInfo honors DISABLE_OFFER_STAGE and DISABLE_COMPLETED_STAGE flags', () => {
  process.env.DISABLE_OFFER_STAGE = 'true';
  process.env.DISABLE_COMPLETED_STAGE = 'true';
  assert.equal(getDisplayStageInfo('offer').label, 'Under Review');
  assert.equal(getDisplayStageInfo('completed').label, 'Placed');

  process.env.DISABLE_OFFER_STAGE = 'false';
  process.env.DISABLE_COMPLETED_STAGE = 'false';
  assert.equal(getDisplayStageInfo('offer').label, 'Offer');
  assert.equal(getDisplayStageInfo('completed').label, 'Completed');
});

test('5. Live CRM runtime edge cases: missing flags, Firestore Timestamps, invalid targets, nullish collections', () => {
  assert.equal(parseTimestampMs(null), 0);
  assert.equal(parseTimestampMs('invalid-date'), 0);
  assert.equal(parseTimestampMs({ seconds: 1760000000, nanoseconds: 0 }), 1760000000 * 1000);
  assert.equal(
    parseTimestampMs({ toDate: () => new Date('2026-10-15T00:00:00.000Z') }),
    new Date('2026-10-15T00:00:00.000Z').getTime()
  );

  const legacyMissingFlags = makeCandidate({
    id: 'cand_legacy',
    full_name: undefined as any,
    flags: undefined as any,
    profiles_count: 'bad' as any,
    custom_daily_target: -5,
    updated_at: { seconds: 1760000000 } as any,
  });

  const firestoreToDateCand = makeCandidate({
    id: 'cand_todate',
    full_name: 'Newer Timestamp Candidate',
    updated_at: { toDate: () => new Date('2026-12-05T00:00:00.000Z') } as any,
  });

  const records = buildPratikProfileProgressRecords({
    user: PRATIK_USER,
    candidates: [legacyMissingFlags, firestoreToDateCand],
    allUsers: null as any,
    applications: undefined as any,
    followUps: [
      { id: 'f_bad', candidate_id: 'cand_legacy', stage: 'sales', followup_date: '', note: '', done: false, created_by: PRATIK_SHAH_USER_ID, created_at: '' },
    ],
    resumeRequests: undefined as any,
    interviews: undefined as any,
    targetRequests: undefined as any,
    todayStr: '2026-12-08',
  });

  assert.equal(records.length, 2);
  // 2026-12-05 (> 2025-10-09 for seconds 1760000000) sorts first
  assert.equal(records[0].candidate.id, 'cand_todate');
  const legacyRec = records.find((r) => r.candidate.id === 'cand_legacy')!;
  assert.equal(legacyRec.completedMilestones, 0);
  assert.equal(legacyRec.milestonePercent, 0);
  assert.equal(legacyRec.profilesCount, 1);
  assert.equal(legacyRec.dailyTarget, 40);
  assert.equal(legacyRec.dailyTargetPercent, 0);
  assert.equal(legacyRec.pendingFollowUpsCount, 1);
  assert.equal(legacyRec.overdueFollowUpsCount, 0);
  assert.equal(legacyRec.nextFollowUp, null);
});

test('6. computePratikDateRange and shiftAnchorDate accurately calculate Daily, Weekly, Monthly, Yearly, Custom ranges', () => {
  assert.equal(computePratikDateRange('all', '2026-12-08'), null);

  // Daily
  const daily = computePratikDateRange('daily', '2026-12-08')!;
  assert.equal(daily.startDate, '2026-12-08');
  assert.equal(daily.endDate, '2026-12-08');

  // Weekly (Tue 2026-12-08 -> Mon 2026-12-07 to Sun 2026-12-13)
  const weekly = computePratikDateRange('weekly', '2026-12-08')!;
  assert.equal(weekly.startDate, '2026-12-07');
  assert.equal(weekly.endDate, '2026-12-13');

  // Monthly (including leap Feb 2024 vs non-leap Feb 2026)
  const feb2024 = computePratikDateRange('monthly', '2024-02-15')!;
  assert.equal(feb2024.startDate, '2024-02-01');
  assert.equal(feb2024.endDate, '2024-02-29');

  const dec2026 = computePratikDateRange('monthly', '2026-12-08')!;
  assert.equal(dec2026.startDate, '2026-12-01');
  assert.equal(dec2026.endDate, '2026-12-31');

  // Yearly
  const yearly = computePratikDateRange('yearly', '2026-12-08')!;
  assert.equal(yearly.startDate, '2026-01-01');
  assert.equal(yearly.endDate, '2026-12-31');

  // Custom (swaps inverted dates cleanly)
  const custom = computePratikDateRange('custom', '2026-12-08', '2026-12-10', '2026-12-01')!;
  assert.equal(custom.startDate, '2026-12-01');
  assert.equal(custom.endDate, '2026-12-10');

  // shiftAnchorDate across boundaries & month-end clamping
  assert.equal(shiftAnchorDate('daily', '2026-12-08', -1), '2026-12-07');
  assert.equal(shiftAnchorDate('daily', '2026-12-08', 1), '2026-12-09');
  assert.equal(shiftAnchorDate('weekly', '2026-12-08', -1), '2026-12-01');
  assert.equal(shiftAnchorDate('monthly', '2026-01-31', 1), '2026-02-28');
  assert.equal(shiftAnchorDate('yearly', '2024-02-29', 1), '2025-02-28');

  // Eastern date conversion & range checks
  assert.equal(toEasternDateString('2026-12-08'), '2026-12-08');
  assert.equal(isDateInRange('2026-12-08', weekly), true);
  assert.equal(isDateInRange('2026-12-06', weekly), false);
});

test('7. Date-filtered buildPratikProfileProgressRecords scopes profiles, applications, and activities accurately for Pratik Shah only', () => {
  const cInDailyViaApp = makeCandidate({
    id: 'c_daily_app',
    full_name: 'Daily App Candidate',
    created_at: '2026-10-01T10:00:00.000Z',
    updated_at: '2026-11-01T10:00:00.000Z',
  });
  const cInWeeklyViaFollowup = makeCandidate({
    id: 'c_weekly_fu',
    full_name: 'Weekly Followup Candidate',
    created_at: '2026-10-01T10:00:00.000Z',
    updated_at: '2026-11-01T10:00:00.000Z',
  });
  const cInMonthlyViaUpdate = makeCandidate({
    id: 'c_monthly_upd',
    full_name: 'Monthly Updated Candidate',
    created_at: '2026-10-01T10:00:00.000Z',
    updated_at: '2026-12-02T15:00:00.000Z',
  });
  const cOldInactive = makeCandidate({
    id: 'c_old_only',
    full_name: 'Old October Candidate',
    created_at: '2026-10-01T10:00:00.000Z',
    updated_at: '2026-10-15T10:00:00.000Z',
  });
  const cOtherRepWithActivity = makeCandidate({
    id: 'c_other_rep',
    full_name: 'Other Sales Rep',
    assigned_sales: 'vakas_1',
    created_at: '2026-12-08T10:00:00.000Z',
    updated_at: '2026-12-08T10:00:00.000Z',
  });

  const apps: Application[] = [
    { id: 'app_1', candidate_id: 'c_daily_app', recruiter_id: 'r1', job_link: 'https://j/1', company_name: 'Co1', applied_at: '2026-12-08', created_at: '2026-12-08T12:00:00Z' },
    { id: 'app_2', candidate_id: 'c_daily_app', recruiter_id: 'r1', job_link: 'https://j/2', company_name: 'Co2', applied_at: '2026-12-08', created_at: '2026-12-08T13:00:00Z' },
    { id: 'app_3', candidate_id: 'c_daily_app', recruiter_id: 'r1', job_link: 'https://j/3', company_name: 'Co3', applied_at: '2026-12-03', created_at: '2026-12-03T13:00:00Z' },
  ];

  const followUps: FollowUp[] = [
    { id: 'fu_week', candidate_id: 'c_weekly_fu', stage: 'marketing_active', followup_date: '2026-12-10', note: 'Weekly sync', done: false, created_by: PRATIK_SHAH_USER_ID, created_at: '2026-12-09' },
    { id: 'fu_old', candidate_id: 'c_weekly_fu', stage: 'marketing_active', followup_date: '2026-11-15', note: 'Older follow-up', done: false, created_by: PRATIK_SHAH_USER_ID, created_at: '2026-11-10' },
  ];

  const resumeReqs: ResumeChangeRequest[] = [
    { id: 'rr_dec', candidate_id: 'c_monthly_upd', recruiter_id: 'r1', details: 'Update Dec', status: 'pending_tl', created_at: '2026-12-02T12:00:00Z', updated_at: '2026-12-02T12:00:00Z' },
    { id: 'rr_oct', candidate_id: 'c_old_only', recruiter_id: 'r1', details: 'Old Oct', status: 'pending_tl', created_at: '2026-10-10T12:00:00Z', updated_at: '2026-10-10T12:00:00Z' },
  ];

  const baseParams = {
    candidates: [cInDailyViaApp, cInWeeklyViaFollowup, cInMonthlyViaUpdate, cOldInactive, cOtherRepWithActivity],
    allUsers: [PRATIK_USER],
    applications: apps,
    followUps,
    resumeRequests: resumeReqs,
    interviews: [] as InterviewSupportRequest[],
    targetRequests: [] as TargetReductionRequest[],
    todayStr: '2026-12-08',
  };

  // All Time (null dateRange) includes all 4 Pratik profiles (never cOtherRepWithActivity)
  const allRecs = buildPratikProfileProgressRecords({ ...baseParams, user: PRATIK_USER, dateRange: null });
  assert.equal(allRecs.length, 4);

  // Daily (2026-12-08) includes only c_daily_app (with 2 periodApps)
  const dailyRange = computePratikDateRange('daily', '2026-12-08')!;
  const dailyRecs = buildPratikProfileProgressRecords({ ...baseParams, user: PRATIK_USER, dateRange: dailyRange });
  assert.deepEqual(dailyRecs.map((r) => r.candidate.id), ['c_daily_app']);
  assert.equal(dailyRecs[0].periodApps, 2);

  // Weekly (2026-12-07..13) includes c_daily_app + c_weekly_fu (with follow-up count scoped to 1 in period)
  const weeklyRange = computePratikDateRange('weekly', '2026-12-08')!;
  const weeklyRecs = buildPratikProfileProgressRecords({ ...baseParams, user: PRATIK_USER, dateRange: weeklyRange });
  assert.deepEqual(weeklyRecs.map((r) => r.candidate.id).sort(), ['c_daily_app', 'c_weekly_fu']);
  const weeklyFuRec = weeklyRecs.find((r) => r.candidate.id === 'c_weekly_fu')!;
  assert.equal(weeklyFuRec.pendingFollowUpsCount, 1);

  // Monthly (Dec 2026) includes c_daily_app (3 periodApps), c_weekly_fu, c_monthly_upd
  const monthlyRange = computePratikDateRange('monthly', '2026-12-08')!;
  const monthlyRecs = buildPratikProfileProgressRecords({ ...baseParams, user: PRATIK_USER, dateRange: monthlyRange });
  assert.deepEqual(monthlyRecs.map((r) => r.candidate.id).sort(), ['c_daily_app', 'c_monthly_upd', 'c_weekly_fu']);
  const decAppRec = monthlyRecs.find((r) => r.candidate.id === 'c_daily_app')!;
  assert.equal(decAppRec.periodApps, 3);

  // Yearly (2026) includes all 4 Pratik profiles
  const yearlyRange = computePratikDateRange('yearly', '2026-12-08')!;
  const yearlyRecs = buildPratikProfileProgressRecords({ ...baseParams, user: PRATIK_USER, dateRange: yearlyRange });
  assert.equal(yearlyRecs.length, 4);

  // Custom range (2026-10-01..2026-10-31) captures c_old_only
  const octRange = computePratikDateRange('custom', '2026-12-08', '2026-10-01', '2026-10-31')!;
  const octRecs = buildPratikProfileProgressRecords({ ...baseParams, user: PRATIK_USER, dateRange: octRange });
  assert.equal(octRecs.some((r) => r.candidate.id === 'c_old_only'), true);

  // Non-Pratik user still receives [] with any date filter
  const deniedRecs = buildPratikProfileProgressRecords({
    ...baseParams,
    user: { id: 'vakas_1', username: 'vakas.panja', email: 'vakas@auriic.co', display_name: 'Vakas', role: 'jpc_sales', created_at: '2026-01-01' },
    dateRange: dailyRange,
  });
  assert.equal(deniedRecs.length, 0);
});
