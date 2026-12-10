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

test('canViewProfileProgressList grants access strictly to higher-authority roles and Pratik Shah', () => {
  assert.equal(canViewProfileProgressList(makeUser({ role: 'administrator' })), true);
  assert.equal(canViewProfileProgressList(makeUser({ role: 'jpc_sysadmin' })), true);
  assert.equal(canViewProfileProgressList(makeUser({ role: 'jpc_manager' })), true);
  assert.equal(canViewProfileProgressList(makeUser({ role: 'jpc_cs', profile_handling_access: 'Day Shift' })), true);

  // Active Pratik Shah is granted access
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
    true
  );
});

test('canViewProfileProgressList denies other lower-level roles, Aurrum roles, deleted users, and null', () => {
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
    'aurrum_team',
  ];

  for (const role of deniedRoles) {
    assert.equal(
      canViewProfileProgressList(makeUser({ role })),
      false,
      `Expected role "${role}" to be denied`
    );
  }

  // Deleted Pratik Shah account is denied
  assert.equal(
    canViewProfileProgressList(
      makeUser({
        id: PRATIK_SHAH_USER_ID,
        username: PRATIK_SHAH_USERNAME,
        email: PRATIK_SHAH_EMAIL,
        display_name: 'Pratik Shah',
        role: 'jpc_sales',
        deleted_at: '2026-12-01T00:00:00.000Z',
      })
    ),
    false
  );

  // Explicitly verify Raj Lal admin account is excluded
  assert.equal(
    canViewProfileProgressList(
      makeUser({
        id: '4kCuf125tBPEb3HYqTLfK8tnDHv2',
        username: 'raj.lal@auriic.co',
        email: 'raj.lal@auriic.co',
        display_name: 'Raj Lal',
        role: 'administrator',
      })
    ),
    false
  );

  // Explicitly verify Aurrum Careers accounts (roles, crm_brand: 'aurrum', @aurrumcareers.com) are denied
  assert.equal(
    canViewProfileProgressList(
      makeUser({
        id: 'HlOK8BkMFZgrPQbNOzkMjDvuhIQ2',
        username: 'rabiya.deraiya@aurrumcareers.com',
        email: 'rabiya.deraiya@aurrumcareers.com',
        display_name: 'Rabiya Deraiya',
        role: 'aurrum_admin',
      })
    ),
    false
  );
  assert.equal(
    canViewProfileProgressList(
      makeUser({
        id: 'LXMoDlLHQOP66vVlPOXICEIll5z2',
        username: 'param.varma@aurrumcareers.com',
        email: 'param.varma@aurrumcareers.com',
        display_name: 'Param Verma',
        role: 'aurrum_admin',
      })
    ),
    false
  );
  assert.equal(
    canViewProfileProgressList(
      makeUser({
        id: 'aurrum-brand-admin',
        username: 'aurrum.manager',
        email: 'manager@auriic.co',
        role: 'administrator',
        crm_brand: 'aurrum',
      })
    ),
    false
  );
  assert.equal(
    canViewProfileProgressList(
      makeUser({
        id: 'aurrum-brand-mgr',
        username: 'aurrum.mgr',
        email: 'mgr@auriic.co',
        role: 'jpc_manager',
        crm_brand: 'aurrum',
      })
    ),
    false
  );
  assert.equal(
    canViewProfileProgressList(
      makeUser({
        id: 'aurrum-domain-admin',
        username: 'member@aurrumcareers.com',
        email: 'member@aurrumcareers.com',
        role: 'administrator',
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

test('buildHigherAuthorityProfileProgressRecords enforces authorization, restricts strictly to Pratik Shah profiles, CS shift scoping, and date filters', () => {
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
  const candPratikNightNov = makeCandidate({
    id: 'c-1b',
    full_name: 'Alpha Night Nov',
    assigned_sales: PRATIK_SHAH_USER_ID,
    shift_preference: 'Night Shift',
    created_at: '2026-11-10T12:00:00.000Z',
    updated_at: '2026-11-15T12:00:00.000Z',
  });
  const candNehaOther = makeCandidate({
    id: 'c-2',
    full_name: 'Beta Candidate',
    assigned_sales: 'sales-2',
    shift_preference: 'Day Shift',
    created_at: '2026-12-01T12:00:00.000Z',
    updated_at: '2026-12-06T12:00:00.000Z',
  });
  const candUnassignedDay = makeCandidate({
    id: 'c-3',
    full_name: 'Gamma Unassigned',
    assigned_sales: undefined,
    shift_preference: 'Day Shift',
    created_at: '2026-12-02T12:00:00.000Z',
    updated_at: '2026-12-07T12:00:00.000Z',
  });
  const candDeletedPratik = makeCandidate({
    id: 'c-del',
    full_name: 'Deleted Cand',
    assigned_sales: PRATIK_SHAH_USER_ID,
    deleted_at: '2026-12-02T00:00:00.000Z',
  });
  const candAurrumPratik = makeCandidate({
    id: 'c-aur',
    full_name: 'Aurrum Cand',
    assigned_sales: PRATIK_SHAH_USER_ID,
    crm_brand: 'aurrum',
  });

  const candidates = [
    candPratikDay,
    candPratikNightNov,
    candNehaOther,
    candUnassignedDay,
    candDeletedPratik,
    candAurrumPratik,
  ];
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
    {
      id: 'app-other-rep',
      candidate_id: 'c-2',
      recruiter_id: 'rec-1',
      job_link: 'https://example.com/jobs/2',
      applied_at: '2026-12-06T14:00:00.000Z',
      created_at: '2026-12-06T14:00:00.000Z',
      company_name: 'OtherCo',
      job_title: 'DE',
    },
  ];
  const followUps: FollowUp[] = [];
  const resumeRequests: ResumeChangeRequest[] = [];
  const interviews: InterviewSupportRequest[] = [];
  const targetRequests: TargetReductionRequest[] = [];

  // Other lower-level roles (e.g. another sales rep or recruiter) and Raj Lal must get empty array
  const rajAdmin = makeUser({
    id: '4kCuf125tBPEb3HYqTLfK8tnDHv2',
    username: 'raj.lal@auriic.co',
    email: 'raj.lal@auriic.co',
    display_name: 'Raj Lal',
    role: 'administrator',
  });
  assert.deepEqual(
    buildHigherAuthorityProfileProgressRecords({
      user: rajAdmin,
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
      user: salesRepB,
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
  const aurrumTeamMember = makeUser({
    id: 'aurrum-team-1',
    username: 'team@aurrumcareers.com',
    email: 'team@aurrumcareers.com',
    display_name: 'Aurrum Team',
    role: 'aurrum_team',
  });
  const aurrumBrandAdmin = makeUser({
    id: 'aurrum-admin-1',
    username: 'admin@aurrumcareers.com',
    email: 'admin@aurrumcareers.com',
    display_name: 'Aurrum Admin',
    role: 'administrator',
    crm_brand: 'aurrum',
  });
  assert.deepEqual(
    buildHigherAuthorityProfileProgressRecords({
      user: aurrumTeamMember,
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
      user: aurrumBrandAdmin,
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

  // Pratik Shah receives strictly his own assigned active non-Aurrum profiles
  const pratikOwnRecords = buildHigherAuthorityProfileProgressRecords({
    user: salesRepA,
    candidates,
    allUsers,
    applications,
    followUps,
    resumeRequests,
    interviews,
    targetRequests,
    todayStr: '2026-12-06',
  });
  assert.deepEqual(
    pratikOwnRecords.map((r) => r.candidate.id).sort(),
    ['c-1', 'c-1b']
  );

  // Admin sees strictly Pratik Shah's active non-Aurrum, non-deleted profiles ONLY
  const adminPratikOnly = buildHigherAuthorityProfileProgressRecords({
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
  assert.deepEqual(
    adminPratikOnly.map((r) => r.candidate.id).sort(),
    ['c-1', 'c-1b']
  );
  const alphaRec = adminPratikOnly.find((r) => r.candidate.id === 'c-1');
  assert.equal(alphaRec?.assignedTeam.sales, 'Pratik Shah');
  assert.equal(alphaRec?.todayApps, 1);

  // Day-shift CS Head only sees Pratik's Day Shift profile (c-1, excluding c-1b Night Shift & other reps)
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
    dayCsRecords.map((r) => r.candidate.id),
    ['c-1']
  );

  // Date range filter excludes November-only Pratik profile when filtering December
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
  assert.deepEqual(
    decRecords.map((r) => r.candidate.id),
    ['c-1']
  );
});
