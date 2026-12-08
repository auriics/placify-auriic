import { Candidate, User, isAurrumRole } from '../types';
import {
  canUserAccessCandidate,
  canViewTeamProfileDistribution,
} from './permissions';

export interface RecruiterProfileGroup {
  recruiter: User;
  candidates: Candidate[];
  count: number;
  stages: Record<string, number>;
}

export interface TeamLeaderCluster {
  leader: User;
  directCandidates: Candidate[];
  directCount: number;
  recruitersDetails: RecruiterProfileGroup[];
  totalCount: number;
}

export interface LeaderboardRecruiterRow {
  recruiter: User;
  leaderName: string;
  candidates: Candidate[];
  count: number;
  stages: Record<string, number>;
}

export interface TeamProfileDistributionData {
  clusters: TeamLeaderCluster[];
  independentRecruiters: RecruiterProfileGroup[];
  globalLeaderboard: LeaderboardRecruiterRow[];
}

function buildStageCounts(list: Candidate[]): Record<string, number> {
  return list.reduce((acc, c) => {
    const stageKey = c.current_stage || 'unknown';
    acc[stageKey] = (acc[stageKey] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
}

function sortCandidatesByName(list: Candidate[]): Candidate[] {
  return [...list].sort((a, b) =>
    (a.full_name || '').trim().localeCompare((b.full_name || '').trim())
  );
}

/**
 * Builds Team Leader clusters, recruiter-wise assigned profile lists, and leaderboard rows
 * from actual CRM data, strictly enforcing role visibility boundaries.
 */
export function buildTeamLeaderProfileClusters(
  team: User[],
  candidates: Candidate[],
  currentUser: User | null | undefined
): TeamProfileDistributionData {
  if (!canViewTeamProfileDistribution(currentUser)) {
    return {
      clusters: [],
      independentRecruiters: [],
      globalLeaderboard: [],
    };
  }

  const activeTeam = (Array.isArray(team) ? team : []).filter(
    (u) => !u.deleted_at && !isAurrumRole(u.role)
  );

  const activeCandidates = (Array.isArray(candidates) ? candidates : []).filter((c) => {
    if (!c || c.deleted_at || c.crm_brand === 'aurrum') return false;
    if (currentUser?.role === 'jpc_cs') {
      return canUserAccessCandidate(c, currentUser, activeTeam);
    }
    return true;
  });

  const allMarketingLeaders = activeTeam.filter((u) => u.role === 'jpc_marketing');
  const allRecruiters = activeTeam.filter((u) => u.role === 'jpc_recruiter');

  const isTeamLeaderOnly = currentUser?.role === 'jpc_marketing';

  const visibleLeaders = isTeamLeaderOnly
    ? allMarketingLeaders.filter((l) => String(l.id) === String(currentUser?.id))
    : allMarketingLeaders;

  const visibleRecruiters = isTeamLeaderOnly
    ? allRecruiters.filter((r) => String(r.leader_id) === String(currentUser?.id))
    : allRecruiters;

  // Pre-index candidates by assigned_recruiter and direct assigned_marketing_leader (no recruiter)
  const byRecruiter = new Map<string, Candidate[]>();
  const directByLeader = new Map<string, Candidate[]>();

  for (let i = 0; i < activeCandidates.length; i++) {
    const c = activeCandidates[i];
    const recId = c.assigned_recruiter ? String(c.assigned_recruiter).trim() : '';
    if (recId) {
      const bucket = byRecruiter.get(recId) || [];
      bucket.push(c);
      byRecruiter.set(recId, bucket);
    } else if (c.assigned_marketing_leader) {
      const tlId = String(c.assigned_marketing_leader).trim();
      if (tlId) {
        const bucket = directByLeader.get(tlId) || [];
        bucket.push(c);
        directByLeader.set(tlId, bucket);
      }
    }
  }

  const leaderNameById = new Map<string, string>();
  allMarketingLeaders.forEach((l) => {
    leaderNameById.set(String(l.id), l.display_name || l.username);
  });

  const clusters: TeamLeaderCluster[] = visibleLeaders
    .map((leader) => {
      const directCandidates = sortCandidatesByName(
        directByLeader.get(String(leader.id)) || []
      );
      const leaderRecruiters = visibleRecruiters.filter(
        (r) => String(r.leader_id) === String(leader.id)
      );

      const recruitersDetails: RecruiterProfileGroup[] = leaderRecruiters
        .map((recruiter) => {
          const recCandidates = sortCandidatesByName(
            byRecruiter.get(String(recruiter.id)) || []
          );
          return {
            recruiter,
            candidates: recCandidates,
            count: recCandidates.length,
            stages: buildStageCounts(recCandidates),
          };
        })
        .sort(
          (a, b) =>
            b.count - a.count ||
            (a.recruiter.display_name || '').localeCompare(b.recruiter.display_name || '')
        );

      const recruitersTotalCount = recruitersDetails.reduce((sum, rd) => sum + rd.count, 0);

      return {
        leader,
        directCandidates,
        directCount: directCandidates.length,
        recruitersDetails,
        totalCount: directCandidates.length + recruitersTotalCount,
      };
    })
    .sort(
      (a, b) =>
        b.totalCount - a.totalCount ||
        (a.leader.display_name || '').localeCompare(b.leader.display_name || '')
    );

  const leaderIdsSet = new Set(allMarketingLeaders.map((l) => String(l.id)));

  const independentRecruiters: RecruiterProfileGroup[] = isTeamLeaderOnly
    ? []
    : visibleRecruiters
        .filter((r) => !r.leader_id || !leaderIdsSet.has(String(r.leader_id)))
        .map((recruiter) => {
          const recCandidates = sortCandidatesByName(
            byRecruiter.get(String(recruiter.id)) || []
          );
          return {
            recruiter,
            candidates: recCandidates,
            count: recCandidates.length,
            stages: buildStageCounts(recCandidates),
          };
        })
        .sort(
          (a, b) =>
            b.count - a.count ||
            (a.recruiter.display_name || '').localeCompare(b.recruiter.display_name || '')
        );

  const globalLeaderboard: LeaderboardRecruiterRow[] = visibleRecruiters
    .map((recruiter) => {
      const recCandidates = sortCandidatesByName(
        byRecruiter.get(String(recruiter.id)) || []
      );
      const leaderName =
        (recruiter.leader_id && leaderNameById.get(String(recruiter.leader_id))) ||
        'Independent';
      return {
        recruiter,
        leaderName,
        candidates: recCandidates,
        count: recCandidates.length,
        stages: buildStageCounts(recCandidates),
      };
    })
    .sort(
      (a, b) =>
        b.count - a.count ||
        (a.recruiter.display_name || '').localeCompare(b.recruiter.display_name || '')
    );

  return {
    clusters,
    independentRecruiters,
    globalLeaderboard,
  };
}
