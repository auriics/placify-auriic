import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canViewProfileProgressList } from '../src/lib/permissions';
import {
  PRATIK_SHAH_EMAIL,
  PRATIK_SHAH_USER_ID,
  PRATIK_SHAH_USERNAME,
  buildHigherAuthorityProfileProgressRecords,
  computePratikDateRange,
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

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'user-1',
    username: 'user1',
    display_name: 'User One',
    email: 'user1@auriic.co',
    role: 'jpc_sales',
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    id: 'cand-1',
    full_name: 'Test Candidate',
    email: 'cand@example.com',
    phone: '555-0100',
    whatsapp: '555-0100',
    job_interest: 'Software Engineer',
    domain_interested: 'Full Stack',
    location: 'TX',
    education: 'MS CS',
    degree: 'Master of Science',
    university: 'UT Austin',
    graduation_year: '2024',
    experience_years: '4',
    current_company: 'Acme Inc',
    current_designation: 'Engineer',
    skills: 'React, TypeScript',
    linkedin_url: '',
    lead_source: 'LinkedIn',
    lead_generated_by: 'lg-1',
    assigned_sales: 'sales-1',
    assigned_cs: 'cs-day-1',
    assigned_recruiter: 'rec-1',
    assigned_marketing_leader: 'tl-1',
    assigned_resume: 'res-1',
    assigned_marketing: null,
    package_name: 'Pro Plan',
    package_amount: 2500,
    domain_suggested: 'React / Node',
    notes: 'Initial note',
    current_stage: 'marketing_active',
    shift_preference: 'Day Shift',
    flags: makeFlags(),
    deleted_at: null,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-05T15:00:00.000Z',
    ...overrides,
  };
}

test('canViewProfileProgressList grants access strictly to higher-authority roles', () => {
  assert.equal(canViewProfileProgressList(makeUser({ role: 'administrator' })), true);
  assert.equal(canViewProfileProgressList(makeUser({ role: 'jpc_sysadmin' })), true);
  assert.equal(canViewProfileProgressList(makeUser({ role: 'jpc_manager' })), true);
  assert.equal(canViewProfileProgressList(makeUser({ role: 'jpc_cs', profile_handling_access: 'Day Shift' })), true);
});

test('canViewProfileProgressList denies lower-level roles, Aurrum roles, deleted users, and null', () => {
  const deniedRoles: User['role'][] = [
    'jpc_sales',
    'jpc_lead_gen',
    'jpc_recruiter',
    'jpc_resume',
    'jpc_marketing',
    'jpc_marketing_support',
    'jpc_proxy',
    'jpc_compliance_person',
    'candidate',
    'jpc_candidate',
    'aurrum_admin',
    'aurrum_sales',
  ];

  for (const role of deniedRoles) {
    assert.equal(
      canViewProfileProgressList(makeUser({ role })),
      false,
      `Expected role "${role}" to be denied`
    );
  }

  // Explicitly verify Pratik Shah (jpc_sales) is denied from higher-authority sidebar view
  assert.equal(
    canViewProfileProgressList(
      makeUser({
        id: PRATIK_SHAH_USER_ID,
        username: PRATIK_SHAH_USERNAME,
        email: PRATIK_SHAH_EMAIL,
        display_name: 'Pratik Shah',
        role: 'jpc_sales',
      })
    ),
    false
  );

  // Deleted higher-authority user is denied
  assert.equal(
    canViewProfileProgressList(
      makeUser({ role: 'administrator', deleted_at: '2026-12-01T00:00:00.000Z' })
    ),
    false
  );

  assert.equal(canViewProfileProgressList(null), false);
  assert.equal(canViewProfileProgressList(undefined), false);
});

test('buildHigherAuthorityProfileProgressRecords enforces authorization, sales rep filtering, CS shift scoping, and date filters', () => {
  const adminUser = makeUser({ id: 'admin-1', role: 'administrator', display_name: 'Admin' });
  const dayCsUser = makeUser({
    id: 'cs-day-1',
    role: 'jpc_cs',
    display_name: 'Day CS',
    profile_handling_access: 'Day Shift',
  });
  const salesRepA = makeUser({
    id: PRATIK_SHAH_USER_ID,
    username: PRATIK_SHAH_USERNAME,
    email: PRATIK_SHAH_EMAIL,
    display_name: 'Pratik Shah',
    role: 'jpc_sales',
  });
  const salesRepB = makeUser({ id: 'sales-2', display_name: 'Neha Patel', role: 'jpc_sales' });
  const recruiterUser = makeUser({ id: 'rec-1', display_name: 'Recruiter One', role: 'jpc_recruiter' });

  const allUsers = [adminUser, dayCsUser, salesRepA, salesRepB, recruiterUser];

  const candPratikDay = makeCandidate({
    id: 'c-1',
    full_name: 'Alpha Candidate',
    assigned_sales: PRATIK_SHAH_USER_ID,
    shift_preference: 'Day Shift',
    created_at: '2026-12-01T12:00:00.000Z',
    updated_at: '2026-12-06T12:00:00.000Z',
  });
  const candNehaNight = makeCandidate({
    id: 'c-2',
    full_name: 'Beta Candidate',
    assigned_sales: 'sales-2',
    shift_preference: 'Night Shift',
    created_at: '2026-11-10T12:00:00.000Z',
    updated_at: '2026-11-15T12:00:00.000Z',
  });
  const candUnassignedDay = makeCandidate({
    id: 'c-3',
    full_name: 'Gamma Unassigned',
    assigned_sales: undefined,
    shift_preference: 'Day Shift',
    created_at: '2026-12-02T12:00:00.000Z',
    updated_at: '2026-12-07T12:00:00.000Z',
  });
  const candDeleted = makeCandidate({
    id: 'c-del',
    full_name: 'Deleted Cand',
    deleted_at: '2026-12-02T00:00:00.000Z',
  });
  const candAurrum = makeCandidate({
    id: 'c-aur',
    full_name: 'Aurrum Cand',
    crm_brand: 'aurrum',
  });

  const candidates = [candPratikDay, candNehaNight, candUnassignedDay, candDeleted, candAurrum];
  const applications: Application[] = [
    {
      id: 'app-1',
      candidate_id: 'c-1',
      recruiter_id: 'rec-1',
      job_link: 'https://example.com/jobs/1',
      applied_at: '2026-12-06T14:00:00.000Z',
      created_at: '2026-12-06T14:00:00.000Z',
      company_name: 'Acme',
      job_title: 'SWE',
    },
  ];
  const followUps: FollowUp[] = [];
  const resumeRequests: ResumeChangeRequest[] = [];
  const interviews: InterviewSupportRequest[] = [];
  const targetRequests: TargetReductionRequest[] = [];

  // Unauthorized roles must get empty array
  assert.deepEqual(
    buildHigherAuthorityProfileProgressRecords({
      user: salesRepA,
      candidates,
      allUsers,
      applications,
      followUps,
      resumeRequests,
      interviews,
      targetRequests,
    }),
    []
  );
  assert.deepEqual(
    buildHigherAuthorityProfileProgressRecords({
      user: recruiterUser,
      candidates,
      allUsers,
      applications,
      followUps,
      resumeRequests,
      interviews,
      targetRequests,
    }),
    []
  );

  // Admin sees all active non-Aurrum, non-deleted profiles with resolved Sales Owner
  const adminAll = buildHigherAuthorityProfileProgressRecords({
    user: adminUser,
    candidates,
    allUsers,
    applications,
    followUps,
    resumeRequests,
    interviews,
    targetRequests,
    todayStr: '2026-12-06',
  });
  assert.equal(adminAll.length, 3);
  const alphaRec = adminAll.find((r) => r.candidate.id === 'c-1');
  assert.equal(alphaRec?.assignedTeam.sales, 'Pratik Shah');
  assert.equal(alphaRec?.todayApps, 1);

  // Admin filtering by specific sales rep
  const filteredPratik = buildHigherAuthorityProfileProgressRecords({
    user: adminUser,
    candidates,
    allUsers,
    applications,
    followUps,
    resumeRequests,
    interviews,
    targetRequests,
    salesRepId: PRATIK_SHAH_USER_ID,
  });
  assert.deepEqual(
    filteredPratik.map((r) => r.candidate.id),
    ['c-1']
  );

  // Admin filtering by unassigned sales
  const filteredUnassigned = buildHigherAuthorityProfileProgressRecords({
    user: adminUser,
    candidates,
    allUsers,
    applications,
    followUps,
    resumeRequests,
    interviews,
    targetRequests,
    salesRepId: 'unassigned',
  });
  assert.deepEqual(
    filteredUnassigned.map((r) => r.candidate.id),
    ['c-3']
  );

  // Day-shift CS Head only sees Day Shift candidates (c-1 and c-3, NOT c-2 Night Shift)
  const dayCsRecords = buildHigherAuthorityProfileProgressRecords({
    user: dayCsUser,
    candidates,
    allUsers,
    applications,
    followUps,
    resumeRequests,
    interviews,
    targetRequests,
  });
  assert.deepEqual(
    dayCsRecords.map((r) => r.candidate.id).sort(),
    ['c-1', 'c-3']
  );

  // Date range filter excludes November-only c-2 when filtering December daily
  const decRange = computePratikDateRange('monthly', '2026-12-06');
  const decRecords = buildHigherAuthorityProfileProgressRecords({
    user: adminUser,
    candidates,
    allUsers,
    applications,
    followUps,
    resumeRequests,
    interviews,
    targetRequests,
    todayStr: '2026-12-06',
    dateRange: decRange,
  });
  assert.equal(decRecords.some((r) => r.candidate.id === 'c-2'), false);
  assert.equal(decRecords.some((r) => r.candidate.id === 'c-1'), true);
});
