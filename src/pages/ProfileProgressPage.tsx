import React, { useEffect, useState } from 'react';
import { collection, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { subscribeToCollection, subscribeToQuery } from '../services/storage';
import { canViewProfileProgressList } from '../lib/permissions';
import { isAurrumRestrictedForUser } from '../lib/featureFlags';
import {
  Application,
  Candidate,
  FollowUp,
  InterviewSupportRequest,
  ResumeChangeRequest,
  TargetReductionRequest,
  User,
  isAurrumRole,
} from '../types';
import { PratikProfileProgressList } from '../components/PratikProfileProgressList';
import { CandidateSheet } from '../components/CandidateSheet';

export const ProfileProgressPage: React.FC = () => {
  const { user, isAuthReady } = useAuth();
  const isAuthorized = canViewProfileProgressList(user);

  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [resumeRequests, setResumeRequests] = useState<ResumeChangeRequest[]>([]);
  const [interviews, setInterviews] = useState<InterviewSupportRequest[]>([]);
  const [targetRequests, setTargetRequests] = useState<TargetReductionRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  useEffect(() => {
    if (!isAuthReady || !isAuthorized) {
      setIsLoading(false);
      return;
    }

    const unsubCandidates = subscribeToCollection<Candidate>('jpc_candidates', (data) => {
      setCandidates(data);
      setIsLoading(false);
    });

    const unsubUsers = subscribeToCollection<User>('jpc_users', (data) => {
      let filtered = data;
      if (isAurrumRestrictedForUser(user)) {
        filtered = filtered.filter((u) => !isAurrumRole(u.role));
      }
      setAllUsers(filtered);
    });

    const unsubFollowUps = subscribeToCollection<FollowUp>('jpc_followups', (data) => {
      setFollowUps(data);
    });

    const unsubResumeRequests = subscribeToCollection<ResumeChangeRequest>('jpc_resume_requests', (data) => {
      setResumeRequests(data);
    });

    const unsubInterviews = subscribeToCollection<InterviewSupportRequest>('jpc_interview_requests', (data) => {
      let filtered = data;
      if (isAurrumRestrictedForUser(user)) {
        filtered = filtered.filter((i: any) => i?.crm_brand !== 'aurrum');
      }
      setInterviews(filtered);
    });

    const unsubTargetRequests = subscribeToCollection<TargetReductionRequest>('jpc_target_reductions', (data) => {
      setTargetRequests(data);
    });

    const nowDate = new Date();
    const startOfMonthDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), 1);
    const startOfMonthIso = startOfMonthDate.toISOString().split('T')[0];
    const appsQuery = query(
      collection(db, 'jpc_applications'),
      where('applied_at', '>=', startOfMonthIso)
    );
    const unsubApps = subscribeToQuery<Application>(
      appsQuery,
      (data) => {
        setApplications(data.filter((a: any) => a?.crm_brand !== 'aurrum'));
      },
      'jpc_applications'
    );

    return () => {
      unsubCandidates();
      unsubUsers();
      unsubFollowUps();
      unsubResumeRequests();
      unsubInterviews();
      unsubTargetRequests();
      unsubApps();
    };
  }, [isAuthReady, isAuthorized, user]);

  if (!isAuthorized) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-20">
        <div className="w-10 h-10 border-4 border-accent-blue/30 border-t-accent-blue rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <PratikProfileProgressList
        mode="higher_authority"
        user={user}
        candidates={candidates}
        allUsers={allUsers}
        applications={applications}
        followUps={followUps}
        resumeRequests={resumeRequests}
        interviews={interviews}
        targetRequests={targetRequests}
        onSelectCandidate={(candidate) => {
          setSelectedCandidate(candidate);
          setIsSheetOpen(true);
        }}
      />

      <CandidateSheet
        candidate={selectedCandidate}
        isOpen={isSheetOpen}
        onClose={() => {
          setIsSheetOpen(false);
          setSelectedCandidate(null);
        }}
      />
    </div>
  );
};
