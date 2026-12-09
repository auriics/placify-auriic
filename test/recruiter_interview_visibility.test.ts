import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractRoundEasternDate,
  getEasternDateForInstant,
  isInterviewVisibleToRecruiter,
  isRoundTodayEastern,
  isRoundUpcomingEastern,
  matchesRecruiterIdentity,
  parseRoundEasternStartTime,
} from '../src/lib/recruiterInterviewVisibility';
import { Candidate, CandidateFlags, InterviewRound, InterviewSupportRequest, User } from '../src/types';

function makeFlags(): CandidateFlags {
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
  };
}

function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 'rec-1',
    username: 'rec1@auriic.co',
    display_name: 'Recruiter One',
    email: 'rec1@auriic.co',
    role: 'jpc_recruiter',
    created_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    id: 'cand-1',
    full_name: 'Candidate One',
    phone: '555-0100',
    email: 'cand1@example.com',
    whatsapp: '555-0100',
    job_interest: 'Software Engineer',
    domain_interested: 'Full Stack',
    location: 'TX',
    education: 'MS',
    degree: 'MS',
    university: 'UT',
    graduation_year: '2024',
    experience_years: '4',
    current_company: 'Acme',
    current_designation: 'SWE',
    skills: 'React',
    linkedin_url: '',
    lead_source: 'LinkedIn',
    lead_generated_by: 'lg-1',
    assigned_sales: 'sales-1',
    assigned_cs: 'cs-1',
    assigned_resume: 'res-1',
    assigned_marketing_leader: 'tl-1',
    assigned_recruiter: 'rec-1',
    assigned_marketing: null,
    package_name: 'Pro',
    package_amount: 1000,
    domain_suggested: 'React',
    notes: '',
    current_stage: 'interviewing',
    flags: makeFlags(),
    deleted_at: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-12-09T00:00:00.000Z',
    ...overrides,
  };
}

function makeRequest(overrides: Partial<InterviewSupportRequest> = {}): InterviewSupportRequest {
  return {
    id: 'req-1',
    candidate_id: 'cand-1',
    recruiter_id: 'rec-1',
    cs_id: 'cs-1',
    interview_company_name: 'Acme',
    company_name: 'Acme',
    job_title: 'SWE',
    interview_type: 'technical',
    timezone: 'America/New_York',
    notes: '',
    whatsapp_number: '555-0100',
    job_link: 'https://example.com/job',
    application_link: 'https://example.com/apply',
    job_description: 'Build apps',
    latest_resume_id: 'res-doc-1',
    overall_status: 'confirmed',
    proxy_required: true,
    created_by: 'rec-1',
    created_at: '2026-12-08T10:00:00.000Z',
    updated_at: '2026-12-08T10:00:00.000Z',
    ...overrides,
  };
}

test('matchesRecruiterIdentity resolves id, username, email, and display_name safely', () => {
  const rec = makeUser({ id: 'uid-dharmik', username: 'dparmar@auriic.co', email: 'dparmar@auriic.co', display_name: 'Dharmik Parmar' });
  assert.equal(matchesRecruiterIdentity('uid-dharmik', rec), true);
  assert.equal(matchesRecruiterIdentity('  DPARMAR@AURIIC.CO ', rec), true);
  assert.equal(matchesRecruiterIdentity('dharmik parmar', rec), true);
  assert.equal(matchesRecruiterIdentity('other-id', rec), false);
  assert.equal(matchesRecruiterIdentity('', rec), false);
  assert.equal(matchesRecruiterIdentity('uid-dharmik', null), false);
});

test('isInterviewVisibleToRecruiter includes assigned candidate interviews even when created by CS/Admin/system, while isolating other recruiters and Aurrum', () => {
  const recDharmik = makeUser({ id: 'uid-dharmik', display_name: 'Dharmik Parmar', email: 'dparmar8887@gmail.com' });
  const recOther = makeUser({ id: 'uid-other', display_name: 'Other Recruiter', email: 'other@auriic.co' });
  const csUser = makeUser({ id: 'uid-cs', role: 'jpc_cs', display_name: 'Faiz Ahmadi', email: 'care@placify-crm.com' });

  const candAssignedToDharmik = makeCandidate({ id: 'c-dharmik', assigned_recruiter: 'uid-dharmik' });
  const candAssignedToOther = makeCandidate({ id: 'c-other', assigned_recruiter: 'uid-other' });
  const candAurrum = makeCandidate({ id: 'aur_123', assigned_recruiter: 'uid-dharmik', crm_brand: 'aurrum' });

  // Case 1: CS Head created interview for Dharmik's candidate (recruiter_id = cs-uid, created_by = cs-uid)
  const csCreatedReq = makeRequest({
    id: 'req-cs',
    candidate_id: 'c-dharmik',
    recruiter_id: 'uid-cs',
    created_by: 'uid-cs',
  });
  assert.equal(isInterviewVisibleToRecruiter(csCreatedReq, recDharmik, candAssignedToDharmik), true);
  assert.equal(isInterviewVisibleToRecruiter(csCreatedReq, recOther, candAssignedToDharmik), false);

  // Case 2: Candidate booked via self-booking link (`recruiter_id: 'system'`)
  const systemReq = makeRequest({
    id: 'req-sys',
    candidate_id: 'c-dharmik',
    recruiter_id: 'system',
    created_by: 'system',
  });
  assert.equal(isInterviewVisibleToRecruiter(systemReq, recDharmik, candAssignedToDharmik), true);

  // Case 3: Candidate later reassigned to Dharmik (previous recruiter req keeps req.recruiter_id visibility, new recruiter sees via assigned_recruiter)
  const prevRecReq = makeRequest({
    id: 'req-reassigned',
    candidate_id: 'c-dharmik',
    recruiter_id: 'uid-other',
    created_by: 'uid-other',
  });
  assert.equal(isInterviewVisibleToRecruiter(prevRecReq, recDharmik, candAssignedToDharmik), true);
  assert.equal(isInterviewVisibleToRecruiter(prevRecReq, recOther, candAssignedToDharmik), true);

  // Case 4: Strict isolation for unrelated recruiter
  const unrelatedReq = makeRequest({
    id: 'req-other',
    candidate_id: 'c-other',
    recruiter_id: 'uid-other',
    created_by: 'uid-other',
  });
  assert.equal(isInterviewVisibleToRecruiter(unrelatedReq, recDharmik, candAssignedToOther), false);

  // Case 5: Aurrum brand excluded even if assigned_recruiter matches
  const aurrumReq = makeRequest({
    id: 'req-aur',
    candidate_id: 'aur_123',
    recruiter_id: 'uid-dharmik',
    crm_brand: 'aurrum',
  });
  assert.equal(isInterviewVisibleToRecruiter(aurrumReq, recDharmik, candAurrum), false);

  // Case 6: Non-recruiter user rejected
  assert.equal(isInterviewVisibleToRecruiter(csCreatedReq, csUser, candAssignedToDharmik), false);
});

test('Today and Upcoming classification honors America/New_York EST/EDT across UTC midnight and browser timezones', () => {
  const morningRound: Pick<InterviewRound, 'booked_slot_time' | 'interview_date'> = {
    booked_slot_time: '2026-12-09T09:00:00',
    interview_date: '2026-12-09',
  };
  const midDayRound: Pick<InterviewRound, 'booked_slot_time' | 'interview_date'> = {
    booked_slot_time: '2026-12-09T11:15:00',
    interview_date: '2026-12-09',
  };
  const futureDateRound: Pick<InterviewRound, 'booked_slot_time' | 'interview_date'> = {
    booked_slot_time: '2026-12-10T09:00:00',
    interview_date: '2026-12-10',
  };

  // At 2026-12-09T09:00:00Z = 04:00 AM EST (02:30 PM IST):
  // All three rounds are in the future relative to 04:00 AM EST!
  const earlyMorningEst = new Date('2026-12-09T09:00:00.000Z');
  assert.equal(getEasternDateForInstant(earlyMorningEst), '2026-12-09');
  assert.equal(isRoundTodayEastern(morningRound, earlyMorningEst), true);
  assert.equal(isRoundTodayEastern(midDayRound, earlyMorningEst), true);
  assert.equal(isRoundTodayEastern(futureDateRound, earlyMorningEst), false);

  assert.equal(isRoundUpcomingEastern(morningRound, earlyMorningEst), true);
  assert.equal(isRoundUpcomingEastern(midDayRound, earlyMorningEst), true);
  assert.equal(isRoundUpcomingEastern(futureDateRound, earlyMorningEst), true);

  // Verify parsed UTC timestamp for EST (-05:00) is exact
  assert.equal(parseRoundEasternStartTime(midDayRound)?.toISOString(), '2026-12-09T16:15:00.000Z');

  // Verify summer EDT (-04:00) is exact
  const summerRound = { booked_slot_time: '2026-07-15T11:15:00', interview_date: '2026-07-15' };
  assert.equal(parseRoundEasternStartTime(summerRound)?.toISOString(), '2026-07-15T15:15:00.000Z');

  // At 2026-12-09T15:00:00Z = 10:00 AM EST:
  // 09:00 AM round is Today, no longer Upcoming; 11:15 AM round is both Today and Upcoming
  const tenAmEst = new Date('2026-12-09T15:00:00.000Z');
  assert.equal(isRoundTodayEastern(morningRound, tenAmEst), true);
  assert.equal(isRoundUpcomingEastern(morningRound, tenAmEst), false);
  assert.equal(isRoundTodayEastern(midDayRound, tenAmEst), true);
  assert.equal(isRoundUpcomingEastern(midDayRound, tenAmEst), true);

  // At 2026-12-10T02:00:00Z = 09:00 PM EST on Dec 9 (AFTER UTC midnight Dec 10!):
  // Eastern date is STILL 2026-12-09 so Today's rounds do not vanish at 7 PM EST
  const ninePmEstAfterUtcMidnight = new Date('2026-12-10T02:00:00.000Z');
  assert.equal(getEasternDateForInstant(ninePmEstAfterUtcMidnight), '2026-12-09');
  assert.equal(isRoundTodayEastern(morningRound, ninePmEstAfterUtcMidnight), true);
  assert.equal(isRoundTodayEastern(midDayRound, ninePmEstAfterUtcMidnight), true);

  // Date-only round without time component
  const dateOnlyRound = { interview_date: '2026-12-09' };
  assert.equal(extractRoundEasternDate(dateOnlyRound), '2026-12-09');
  assert.equal(isRoundTodayEastern(dateOnlyRound, earlyMorningEst), true);
  assert.equal(isRoundUpcomingEastern(dateOnlyRound, tenAmEst), true);
});
