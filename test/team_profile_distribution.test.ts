import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canReassignTeamProfiles,
  canViewTeamProfileDistribution,
} from '../src/lib/permissions';
import { buildTeamLeaderProfileClusters } from '../src/lib/teamProfileDistribution';
import { Candidate, CandidateFlags, User } from '../src/types';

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
    ...overrides,
  };
}

function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    id: 'cand_1',
    full_name: 'Candidate One',
    phone: '+1-555-0100',
    email: 'cand@example.com',
    whatsapp: '+1-555-0100',
    job_interest: 'Developer',
    domain_interested: 'Full Stack',
    location: 'NYC',
    education: 'MS',
    degree: 'MS',
    university: 'NYU',
    graduation_year: '2024',
    experience_years: '3',
    current_company: 'Acme',
    current_designation: 'SWE',
    skills: 'React',
    linkedin_url: '',
    lead_source: 'LinkedIn',
    lead_generated_by: null,
    assigned_sales: null,
    assigned_cs: null,
    assigned_resume: null,
    assigned_marketing_leader: null,
    assigned_recruiter: null,
    assigned_marketing: null,
    package_name: 'Standard',
    package_amount: 1000,
    domain_suggested: 'React',
    notes: '',
    current_stage: 'marketing_active',
    flags: makeFlags(),
    deleted_at: null,
    created_at: '2026-10-01T10:00:00.000Z',
    updated_at: '2026-10-01T10:00:00.000Z',
    ...overrides,
  };
}

const ADMIN: User = { id: 'admin_1', username: 'admin', display_name: 'Admin', role: 'administrator', created_at: '2026-01-01' };
const SYSADMIN: User = { id: 'sys_1', username: 'sysadmin', display_name: 'SysAdmin', role: 'jpc_sysadmin', created_at: '2026-01-01' };
const MANAGER: User = { id: 'mgr_1', username: 'mgr', display_name: 'Manager', role: 'jpc_manager', created_at: '2026-01-01' };
const CS_DAY: User = { id: 'cs_1', username: 'care', display_name: 'Faiz', role: 'jpc_cs', profile_handling_access: 'Day Shift', created_at: '2026-01-01' };
const COMPLIANCE_PERSON: User = { id: 'cp_1', username: 'cp', display_name: 'Compliance Person', role: 'jpc_compliance_person', created_at: '2026-01-01' };
const TL_1: User = { id: 'tl_1', username: 'romil.vadiya', display_name: 'Romil Vadiya', email: 'romil@auriic.co', role: 'jpc_marketing', created_at: '2026-01-01' };
const TL_2: User = { id: 'tl_2', username: 'nikhil.sevak', display_name: 'Nikhil Sevak', email: 'nikhil@auriic.co', role: 'jpc_marketing', created_at: '2026-01-01' };
const SPECIALIST_PROXY: User = { id: 'proxy_1', username: 'dishant.patel', display_name: 'Dishant Patel', email: 'dishant.patel@auriic.co', role: 'jpc_proxy', created_at: '2026-01-01' };
const DESIGNATED_PROXY: User = { id: 'proxy_2', username: 'nihalnx09', display_name: 'Nihal Proxy', email: 'nihalnx09@gmail.com', role: 'jpc_marketing_support', created_at: '2026-01-01' };

const REC_1: User = { id: 'rec_1', username: 'rushi', display_name: 'Rushi Sharma', role: 'jpc_recruiter', leader_id: 'tl_1', created_at: '2026-01-01' };
const REC_2: User = { id: 'rec_2', username: 'het', display_name: 'Het Prajapati', role: 'jpc_recruiter', leader_id: 'tl_2', created_at: '2026-01-01' };
const REC_INDEP: User = { id: 'rec_3', username: 'indep', display_name: 'Indep Recruiter', role: 'jpc_recruiter', leader_id: null, created_at: '2026-01-01' };

test('1. canViewTeamProfileDistribution enforces strict authorized role visibility', () => {
  for (const authorized of [ADMIN, SYSADMIN, MANAGER, CS_DAY, COMPLIANCE_PERSON, TL_1, SPECIALIST_PROXY, DESIGNATED_PROXY]) {
    assert.equal(canViewTeamProfileDistribution(authorized), true, `Expected ${authorized.display_name} (${authorized.role}) to be allowed`);
  }

  const unauthorized: (User | null)[] = [
    null,
    { id: 's1', username: 'sales', display_name: 'Sales', role: 'jpc_sales', created_at: '2026-01-01' },
    { id: 'lg1', username: 'lg', display_name: 'Lead Gen', role: 'jpc_lead_gen', created_at: '2026-01-01' },
    REC_1,
    { id: 'res1', username: 'res', display_name: 'Resume', role: 'jpc_resume', created_at: '2026-01-01' },
    { id: 'ms1', username: 'ms', display_name: 'Marketing Support', role: 'jpc_marketing_support', created_at: '2026-01-01' },
    { id: 'c1', username: 'cand', display_name: 'Cand', role: 'candidate', created_at: '2026-01-01' },
    { id: 'c2', username: 'cand2', display_name: 'Cand 2', role: 'jpc_candidate', created_at: '2026-01-01' },
    { id: 'a1', username: 'aurrum', display_name: 'Aurrum Admin', role: 'aurrum_admin', created_at: '2026-01-01' },
    { ...SPECIALIST_PROXY, deleted_at: '2026-11-01' },
  ];

  for (const denied of unauthorized) {
    assert.equal(canViewTeamProfileDistribution(denied), false, `Expected ${denied?.role ?? 'null'} to be denied`);
  }
});

test('2. canReassignTeamProfiles limits reassignment strictly to higher authorities and own TL', () => {
  assert.equal(canReassignTeamProfiles(ADMIN, REC_1), true);
  assert.equal(canReassignTeamProfiles(SYSADMIN, REC_2), true);
  assert.equal(canReassignTeamProfiles(MANAGER, REC_1), true);
  assert.equal(canReassignTeamProfiles(CS_DAY, REC_1), true);

  // TL can reassign within their own cluster only
  assert.equal(canReassignTeamProfiles(TL_1, REC_1), true);
  assert.equal(canReassignTeamProfiles(TL_1, REC_2), false);

  // Specialist/Proxy team members & Compliance Person are view-only
  assert.equal(canReassignTeamProfiles(SPECIALIST_PROXY, REC_1), false);
  assert.equal(canReassignTeamProfiles(DESIGNATED_PROXY, REC_1), false);
  assert.equal(canReassignTeamProfiles(COMPLIANCE_PERSON, REC_1), false);
});

test('3. buildTeamLeaderProfileClusters groups recruiter-wise profile names under each Team Leader with RBAC isolation', () => {
  const team = [ADMIN, CS_DAY, TL_1, TL_2, SPECIALIST_PROXY, REC_1, REC_2, REC_INDEP];
  const candidates: Candidate[] = [
    makeCandidate({ id: 'c1', full_name: 'Varun Cholleti', assigned_marketing_leader: 'tl_1', assigned_recruiter: 'rec_1', shift_preference: 'Day Shift' }),
    makeCandidate({ id: 'c2', full_name: 'Aarav Patel', assigned_marketing_leader: 'tl_1', assigned_recruiter: 'rec_1', shift_preference: 'Night Shift' }),
    makeCandidate({ id: 'c3', full_name: 'Direct TL Candidate', assigned_marketing_leader: 'tl_1', assigned_recruiter: null, shift_preference: 'Day Shift' }),
    makeCandidate({ id: 'c4', full_name: 'Bhargavi Yeddla', assigned_marketing_leader: 'tl_2', assigned_recruiter: 'rec_2', shift_preference: 'Day Shift' }),
    makeCandidate({ id: 'c5', full_name: 'Indep Profile', assigned_recruiter: 'rec_3', shift_preference: 'Day Shift' }),
    makeCandidate({ id: 'c_del', full_name: 'Deleted Cand', assigned_marketing_leader: 'tl_1', assigned_recruiter: 'rec_1', deleted_at: '2026-11-01' }),
    makeCandidate({ id: 'c_aurrum', full_name: 'Aurrum Cand', assigned_marketing_leader: 'tl_1', assigned_recruiter: 'rec_1', crm_brand: 'aurrum' }),
  ];

  // 1) Specialist Team sees all TL clusters with recruiter-wise profile name lists (excluding deleted/aurrum)
  const specialistView = buildTeamLeaderProfileClusters(team, candidates, SPECIALIST_PROXY);
  assert.equal(specialistView.clusters.length, 2);
  const tl1Cluster = specialistView.clusters.find((c) => c.leader.id === 'tl_1')!;
  assert.equal(tl1Cluster.directCount, 1);
  assert.deepEqual(tl1Cluster.directCandidates.map((c) => c.full_name), ['Direct TL Candidate']);
  assert.equal(tl1Cluster.recruitersDetails.length, 1);
  assert.equal(tl1Cluster.recruitersDetails[0].count, 2);
  assert.deepEqual(
    tl1Cluster.recruitersDetails[0].candidates.map((c) => c.full_name),
    ['Aarav Patel', 'Varun Cholleti']
  );
  assert.equal(tl1Cluster.totalCount, 3);
  assert.equal(specialistView.independentRecruiters.length, 1);
  assert.deepEqual(specialistView.independentRecruiters[0].candidates.map((c) => c.full_name), ['Indep Profile']);

  // 2) Team Leader (TL_1) is isolated strictly to TL_1 cluster
  const tl1View = buildTeamLeaderProfileClusters(team, candidates, TL_1);
  assert.equal(tl1View.clusters.length, 1);
  assert.equal(tl1View.clusters[0].leader.id, 'tl_1');
  assert.equal(tl1View.independentRecruiters.length, 0);
  assert.equal(tl1View.globalLeaderboard.length, 1);

  // 3) Compliance Head (Day Shift) sees only Day Shift candidates inside clusters
  const csDayView = buildTeamLeaderProfileClusters(team, candidates, CS_DAY);
  const csTl1Rec1 = csDayView.clusters.find((c) => c.leader.id === 'tl_1')!.recruitersDetails[0];
  assert.deepEqual(csTl1Rec1.candidates.map((c) => c.full_name), ['Varun Cholleti']);

  // 4) Unauthorized role receives empty distribution
  const deniedView = buildTeamLeaderProfileClusters(team, candidates, REC_1);
  assert.equal(deniedView.clusters.length, 0);
  assert.equal(deniedView.independentRecruiters.length, 0);
  assert.equal(deniedView.globalLeaderboard.length, 0);
});
