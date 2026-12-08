import React, { useState, useEffect, useMemo } from 'react';
import { isInterviewProxyTerminologyHidden } from '../lib/featureFlags';
import { useAuth } from '../contexts/AuthContext';
import { subscribeToCollection, saveUser, generateId } from '../services/storage';
import { Users, UserPlus, Shield, Mail, Phone, MoreVertical, Edit2, Trash2, X, Save, AlertCircle, ShieldCheck, UserCheck, Lock, Copy, TrendingUp, Sparkles, CheckCircle2, Loader2, Sun, Moon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, isUserOnLeaveDuring, isUserCurrentlyOnLeave, isUserEffectivelyOnLeave, formatLeavePeriod, getEasternDate } from '../lib/utils';
import { syncUserLeaveAvailability, checkAndExpireTeamLeaves, hasActiveOrFutureLeave } from '../services/interviewService';
import { User, UserRole, Candidate, isAurrumRole, ProfileHandlingAccess } from '../types';
import { Modal } from '../components/Modal';
import { SMTPConfigModal } from '../components/SMTPConfigModal';
import { sendWelcomeEmail } from '../services/welcomeEmail';
import { MarketingProfileDashboard } from '../components/MarketingProfileDashboard';
import { LeadRoundRobinDashboard } from '../components/LeadRoundRobinDashboard';
import { useToast } from '../contexts/ToastContext';
import { deleteDoc, doc, setDoc, getDocs, collection, writeBatch, query, where, updateDoc } from 'firebase/firestore';
import { db, firebaseConfig } from '../firebase';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, signOut as secondarySignOut, updateProfile, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { RotateCw } from 'lucide-react';
import { archiveDeletedUser } from '../utils/recruiterResolver';
import { canViewTeamProfileDistribution, isProxyUser } from '../lib/permissions';

const cleanUserForFirestore = (userObj: Record<string, any>): User => {
  const cleaned: Record<string, any> = {};
  Object.entries(userObj).forEach(([key, value]) => {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  });
  return cleaned as User;
};

const ROLES: {
  value: UserRole;
  label: string;
  icon: any;
  color: string;
  description: string;
  sidebarModules: string[];
}[] = [
  {
    value: 'administrator',
    label: 'Administrator',
    icon: ShieldCheck,
    color: 'text-accent-red',
    description: 'Full system access across Auriic CRM.',
    sidebarModules: ['All Auriic CRM Modules', 'System & Team Admin'],
  },
  {
    value: 'jpc_sysadmin',
    label: 'System Admin',
    icon: ShieldCheck,
    color: 'text-accent-red',
    description: 'Full system administration across Auriic CRM.',
    sidebarModules: ['All Auriic CRM Modules', 'System & Team Admin'],
  },
  {
    value: 'jpc_manager',
    label: 'Auriic Manager',
    icon: Shield,
    color: 'text-accent-purple',
    description: 'Management oversight across Auriic CRM.',
    sidebarModules: ['Dashboard', 'CRM Leads & Sales', 'Pipeline', 'Candidates', 'Team'],
  },
  {
    value: 'jpc_lead_gen',
    label: 'Lead Generation',
    icon: UserPlus,
    color: 'text-accent-amber',
    description: 'Auriic CRM lead generation, candidate intake, and follow-up tracking.',
    sidebarModules: ['Dashboard', 'Candidates', 'Follow-Ups', 'Not Interested', 'Not Eligible'],
  },
  {
    value: 'jpc_sales',
    label: 'Sales Team',
    icon: UserCheck,
    color: 'text-accent-blue',
    description: 'Auriic CRM sales pipeline, candidate conversions, and follow-ups.',
    sidebarModules: ['Dashboard', 'Pipeline Board', 'Candidates', 'Follow-Ups'],
  },
  {
    value: 'jpc_cs',
    label: 'Compliance Head',
    icon: ShieldCheck,
    color: 'text-accent-teal',
    description: isInterviewProxyTerminologyHidden() ? 'Compliance & QC leadership across Auriic CRM.' : 'Compliance & QC leadership across Auriic CRM and Interview Support.',
    sidebarModules: ['Dashboard', 'Pipeline', 'Candidates', 'Target Compliance', 'Candidate Discussion'],
  },
  {
    value: 'jpc_compliance_person',
    label: 'Compliance Person',
    icon: UserCheck,
    color: 'text-accent-teal',
    description: 'Compliance specialist managing candidate QC, applications, and targets.',
    sidebarModules: ['Dashboard', 'Candidates', 'App Tracker', 'Target Compliance', 'Candidate Discussion'],
  },
  {
    value: 'jpc_resume',
    label: 'Resume Team',
    icon: UserCheck,
    color: 'text-accent-amber',
    description: 'Resume preparation, CV repository, and resume log management.',
    sidebarModules: ['Dashboard', 'Pipeline', 'Candidates', 'Resume Log', 'Resume Prep', 'CV Repository'],
  },
  {
    value: 'jpc_recruiter',
    label: 'Recruiter',
    icon: UserCheck,
    color: 'text-accent-green',
    description: isInterviewProxyTerminologyHidden() ? 'Marketing recruiter handling job applications, RTRs, and candidate discussion.' : 'Marketing recruiter handling job applications, RTRs, and Candidate Discussion.',
    sidebarModules: ['Dashboard', 'Pipeline', 'Candidates', 'App Tracker', 'RTR Log', 'Candidate Discussion'],
  },
  {
    value: 'jpc_marketing',
    label: 'Marketing Leader (TL)',
    icon: Shield,
    color: 'text-accent-gray',
    description: 'Marketing Team Lead managing recruiter clusters and application velocity.',
    sidebarModules: ['Dashboard', 'Pipeline', 'Candidates', 'App Tracker', 'Candidate Discussion', 'Team'],
  },
  {
    value: 'jpc_marketing_support',
    label: isInterviewProxyTerminologyHidden() ? 'Marketing Specialist' : 'Marketing Support',
    icon: UserCheck,
    color: 'text-accent-gray',
    description: isInterviewProxyTerminologyHidden() ? 'Marketing specialist operations for candidate pipeline and follow-ups.' : 'Marketing support operations for candidate pipeline and follow-ups.',
    sidebarModules: ['Dashboard', 'Pipeline', 'Candidates', 'Follow-Ups'],
  },
  {
    value: 'jpc_proxy',
    label: isInterviewProxyTerminologyHidden() ? 'Specialist Team' : 'Proxy Team',
    icon: UserCheck,
    color: 'text-accent-blue',
    description: isInterviewProxyTerminologyHidden() ? 'Technical session specialist.' : 'Interview support proxy specialist for technical interview rounds.',
    sidebarModules: isInterviewProxyTerminologyHidden() ? ['Dashboard', 'Candidate Discussion', 'Team'] : ['Dashboard', 'Candidate Discussion', 'Proxy Support', 'Team'],
  },
  {
    value: 'jpc_candidate',
    label: 'Candidate User',
    icon: UserCheck,
    color: 'text-accent-teal',
    description: 'External candidate portal login linked to a specific candidate profile.',
    sidebarModules: ['Candidate Portal Dashboard'],
  },
];

export const Team: React.FC = () => {
  const { user, isAuthReady } = useAuth();
  const { showToast } = useToast();
  const [team, setTeam] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState<string | null>(null);
  const [generatedEmail, setGeneratedEmail] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [reassigningFrom, setReassigningFrom] = useState<User | null>(null);
  const [reassigningToId, setReassigningToId] = useState<string>('');
  const [isReassigning, setIsReassigning] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isSMTPModalOpen, setIsSMTPModalOpen] = useState(false);
  const [leaveReturnDate, setLeaveReturnDate] = useState('');
  const [leaveStartDate, setLeaveStartDate] = useState('');
  const [leaveEndDate, setLeaveEndDate] = useState('');
  const [userTakingLeave, setUserTakingLeave] = useState<User | null>(null);
  const [userToResetPassword, setUserToResetPassword] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [sendEmailOnReset, setSendEmailOnReset] = useState(true);

  // Welcome email status and states
  const [emailSendingStatus, setEmailSendingStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [emailStatusMessage, setEmailStatusMessage] = useState<string>('');
  const [emailRecipient, setEmailRecipient] = useState<string>('');
  const [isResendingEmail, setIsResendingEmail] = useState(false);

  // Manual welcome email modal state for existing team members
  const [userToSendWelcome, setUserToSendWelcome] = useState<User | null>(null);
  const [manualSendEmailTarget, setManualSendEmailTarget] = useState<string>('');
  const [manualSendPassword, setManualSendPassword] = useState<string>('');
  const [isSendingManualWelcome, setIsSendingManualWelcome] = useState(false);

  const [formData, setFormData] = useState<{
    username: string;
    display_name: string;
    role: UserRole;
    password: string;
    leader_id: string | number | null;
    candidate_id: string;
    portal_link: string;
    is_on_leave: boolean;
    proxy_priority?: number;
    notification_email?: string;
    profile_handling_access?: ProfileHandlingAccess;
  }>({
    username: '',
    display_name: '',
    role: 'jpc_sales' as UserRole,
    password: '',
    leader_id: '' as string | number | null,
    candidate_id: '',
    portal_link: '',
    is_on_leave: false, 
    proxy_priority: 0,
    profile_handling_access: 'Day Shift' as ProfileHandlingAccess,
    notification_email: '',
  });

  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const isSpecialistOnly = Boolean(
    user &&
      isProxyUser(user) &&
      ![
        'administrator',
        'jpc_sysadmin',
        'jpc_manager',
        'jpc_cs',
        'jpc_compliance_person',
        'jpc_marketing',
      ].includes(user.role)
  );
  const [activeTab, setActiveTab] = useState<'members' | 'roles' | 'marketing_profiles' | 'round_robin'>(
    isSpecialistOnly ? 'marketing_profiles' : 'members'
  );

  useEffect(() => {
    if (isSpecialistOnly) {
      setActiveTab('marketing_profiles');
    }
  }, [isSpecialistOnly]);

  useEffect(() => {
    if (!isAuthReady) return;
    const unsub = subscribeToCollection<User>('jpc_users', (data) => {
      // Strictly exclude Aurrum users from the Auriic CRM Team page
      const filtered = data.filter(u => !isAurrumRole(u.role));
      setTeam(filtered);
      setIsLoading(false);
      checkAndExpireTeamLeaves(filtered).catch(() => {});
    });
    const unsubCandidates = subscribeToCollection<Candidate>('jpc_candidates', (data) => {
      setCandidates(data);
    });
    return () => {
      unsub();
      unsubCandidates();
    };
  }, [isAuthReady]);

  const visibleTeam = useMemo(() => {
    if (!user) return [];
    const auriicOnlyTeam = team.filter(u => !isAurrumRole(u.role));
    if (user.role === 'administrator' || user.role === 'jpc_sysadmin' || user.role === 'jpc_manager' || user.role === 'jpc_cs') {
      return auriicOnlyTeam;
    }
    
    if (user.role === 'jpc_compliance_person') {
      return auriicOnlyTeam.filter(u => 
        u.id === user.id || 
        (user.leader_id && (String(u.id) === String(user.leader_id) || String(u.leader_id) === String(user.leader_id)))
      );
    }
    
    const mohitUser = auriicOnlyTeam.find(u => u.username === 'mohit.panchal' || u.email === 'mohit.panchal@auriic.co');
    const isFaiz = (user.role as string) === 'jpc_cs' && (user.username === 'care' || String(user.display_name).toLowerCase().includes('faiz'));
    if (isFaiz && mohitUser) {
      return auriicOnlyTeam.filter(u => String(u.leader_id) === String(mohitUser.id) || String(u.leader_id) === String(user.id) || u.id === mohitUser.id || u.id === user.id);
    }

    if (user.role === 'jpc_marketing') {
      return auriicOnlyTeam.filter(u => String(u.leader_id) === String(user.id) || u.id === user.id);
    }
    return auriicOnlyTeam.filter(u => u.id === user.id);
  }, [team, user]);

  const canManage = (targetRole: UserRole, targetUser?: User) => {
    if (user?.role === 'administrator' || user?.role === 'jpc_sysadmin') return true;
    if (user?.role === 'jpc_manager' && targetRole !== 'administrator' && targetRole !== 'jpc_sysadmin') return true;
    
    // Compliance Head (jpc_cs) can manage their junior Compliance Persons
    if (user?.role === 'jpc_cs') {
      if (targetRole === 'jpc_compliance_person') {
        if (!targetUser || !targetUser.leader_id || String(targetUser.leader_id) === String(user.id)) return true;
      }
    }

    // Faiz (jpc_cs) can manage Mohit's team members and Mohit himself
    const isFaiz = user?.role === 'jpc_cs' && (user.username === 'care' || String(user.display_name).toLowerCase().includes('faiz'));
    if (isFaiz && targetUser) {
      const mohitUser = team.find(u => u.username === 'mohit.panchal' || u.email === 'mohit.panchal@auriic.co');
      if (mohitUser && (String(targetUser.leader_id) === String(mohitUser.id) || String(targetUser.leader_id) === String(user.id) || targetUser.id === mohitUser.id)) {
        return true;
      }
    }
    return false;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.username || !formData.display_name) return;
    if (!editingUser && !formData.password) {
      showToast('Password is required for new users', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const cleanUsername = formData.username.trim();
      const email = cleanUsername.includes('@') ? cleanUsername : `${cleanUsername}@placify-crm.com`;
      const defaultRole = (user?.role === 'aurrum_admin' ? 'aurrum_sales' : 'jpc_sales') as UserRole;
      
      // Local validation for duplicate username in Firestore
      const isDuplicate = team.some(u => 
        u.username.toLowerCase() === cleanUsername.toLowerCase() && 
        (!editingUser || u.id !== editingUser.id)
      );

      if (isDuplicate) {
        showToast('A team member with this username already exists.', 'error');
        setIsLoading(false);
        return;
      }

      let userId = editingUser?.id;

      if (!editingUser) {
        // Create Firebase Auth user using a secondary app instance
        // This allows creating a user without logging out the current admin
        const secondaryApp =
          getApps().find(a => a.name === 'SecondaryTeam') ||
          initializeApp(firebaseConfig, 'SecondaryTeam');
        const secondaryAuth = getAuth(secondaryApp);
        
        try {
          const { user: fUser } = await createUserWithEmailAndPassword(
            secondaryAuth, 
            email, 
            formData.password
          );
          await updateProfile(fUser, { displayName: formData.display_name });
          
          userId = fUser.uid;
          
          const newUser = cleanUserForFirestore({
            id: userId,
            username: cleanUsername,
            display_name: formData.display_name.trim(),
            email: email,
            role: formData.role,
            leader_id: (formData.role === 'jpc_recruiter' || formData.role === 'jpc_compliance_person') ? (formData.leader_id || null) : null,
            candidate_id: formData.role === 'jpc_candidate' ? (formData.candidate_id || null) : null,
            is_on_leave: formData.is_on_leave || false,
            proxy_priority: formData.role === 'jpc_proxy' ? formData.proxy_priority : undefined,
            ...(formData.role === 'jpc_cs' ? { profile_handling_access: formData.profile_handling_access || 'Day Shift' } : {}),
            ...(formData.role === 'jpc_sales' ? { sales_availability_status: 'Active' as const } : {}),
            created_at: new Date().toISOString(),
          });

          if (formData.role === 'jpc_candidate' && formData.candidate_id) {
            await setDoc(doc(db, 'jpc_candidates', formData.candidate_id), { 
              portal_link: formData.portal_link || null 
            }, { merge: true });
          }

          await setDoc(doc(db, 'jpc_users', String(newUser.id)), newUser);
          await secondarySignOut(secondaryAuth);
          
          setGeneratedEmail(email);
          setGeneratedPassword(formData.password);

          // Automatically send branded Auriic Placify welcome email via SMTP with credentials
          const targetRecipient = (formData.notification_email?.trim()) || email;
          setEmailRecipient(targetRecipient);
          setEmailSendingStatus('sending');
          setEmailStatusMessage('');

          sendWelcomeEmail({
            to: targetRecipient,
            displayName: formData.display_name.trim(),
            username: cleanUsername,
            email: email,
            password: formData.password,
            role: formData.role,
            loginUrl: window.location.origin
          }).then((res) => {
            if (res.success) {
              setEmailSendingStatus('sent');
              setEmailStatusMessage(`Welcome email delivered via SMTP to ${targetRecipient}`);
              showToast(`Account created & welcome email sent to ${targetRecipient}!`, 'success');
            } else {
              setEmailSendingStatus('failed');
              setEmailStatusMessage(res.error || 'SMTP delivery failed');
              showToast(`Account created! (Welcome email: ${res.error || 'Check SMTP'})`, 'info');
            }
          }).catch((err) => {
            setEmailSendingStatus('failed');
            setEmailStatusMessage(err.message || 'SMTP delivery failed');
          });

          showToast('Team member account created successfully!', 'success');
        } catch (authError: any) {
          console.error('Auth creation error:', authError);
          let message = 'Failed to create team member account';
          
          if (authError.code === 'auth/email-already-in-use') {
            // 1. Try to find if this user already exists in Firestore
            const usersSnap = await getDocs(query(collection(db, 'jpc_users'), where('email', '==', email)));
            
            if (!usersSnap.empty) {
              const existingUser = usersSnap.docs[0].data() as User;
              
              const updatedUser = cleanUserForFirestore({
                ...existingUser,
                username: cleanUsername,
                display_name: formData.display_name.trim(),
                email: email,
                role: formData.role,
                leader_id: (formData.role === 'jpc_recruiter' || formData.role === 'jpc_compliance_person') ? (formData.leader_id || null) : null,
                candidate_id: formData.role === 'jpc_candidate' ? (formData.candidate_id || null) : null,
                ...(formData.role === 'jpc_sales'
                  ? { sales_availability_status: existingUser.sales_availability_status || 'Active' }
                  : {}),
              });

              if (formData.role === 'jpc_candidate' && formData.candidate_id) {
                await setDoc(doc(db, 'jpc_candidates', formData.candidate_id), { 
                  portal_link: formData.portal_link || null 
                }, { merge: true });
              }

              await setDoc(doc(db, 'jpc_users', String(existingUser.id)), updatedUser);
              showToast('Existing account updated with new role!', 'success');
              setIsLoading(false);
              setIsModalOpen(false);
              setEditingUser(null);
              setFormData({ username: '', display_name: '', role: defaultRole, password: '', leader_id: null, candidate_id: '', portal_link: '', is_on_leave: false, proxy_priority: 0, notification_email: '' });
              return;
            } else {
              // Auth account exists without a Firestore jpc_users record (e.g. from an interrupted creation).
              // Recover the Auth UID if password matches, or register the profile in jpc_users so AuthContext links it on login.
              let recoveredUid: string | null = null;
              try {
                const signInResult = await signInWithEmailAndPassword(secondaryAuth, email, formData.password);
                recoveredUid = signInResult.user.uid;
                await updateProfile(signInResult.user, { displayName: formData.display_name.trim() });
                await secondarySignOut(secondaryAuth);
              } catch (recoverSignInErr) {
                console.warn('Could not sign in to existing Auth account during recovery, creating Firestore profile:', recoverSignInErr);
              }

              const targetUid = recoveredUid || generateId('usr_');
              const recoveredUser = cleanUserForFirestore({
                id: targetUid,
                username: cleanUsername,
                display_name: formData.display_name.trim(),
                email: email,
                role: formData.role,
                leader_id: (formData.role === 'jpc_recruiter' || formData.role === 'jpc_compliance_person') ? (formData.leader_id || null) : null,
                candidate_id: formData.role === 'jpc_candidate' ? (formData.candidate_id || null) : null,
                is_on_leave: formData.is_on_leave || false,
                ...(formData.role === 'jpc_sales' ? { sales_availability_status: 'Active' as const } : {}),
                created_at: new Date().toISOString(),
              });

              if (formData.role === 'jpc_candidate' && formData.candidate_id) {
                await setDoc(doc(db, 'jpc_candidates', formData.candidate_id), {
                  portal_link: formData.portal_link || null,
                }, { merge: true });
              }

              await setDoc(doc(db, 'jpc_users', String(recoveredUser.id)), recoveredUser);
              setGeneratedEmail(email);
              setGeneratedPassword(formData.password);

              // Send welcome email on recovery
              const targetRecipient = (formData.notification_email?.trim()) || email;
              setEmailRecipient(targetRecipient);
              setEmailSendingStatus('sending');
              setEmailStatusMessage('');
              sendWelcomeEmail({
                to: targetRecipient,
                displayName: formData.display_name.trim(),
                username: cleanUsername,
                email: email,
                password: formData.password,
                role: formData.role,
                loginUrl: window.location.origin
              }).then(res => {
                if (res.success) {
                  setEmailSendingStatus('sent');
                  setEmailStatusMessage(`Welcome email delivered via SMTP to ${targetRecipient}`);
                } else {
                  setEmailSendingStatus('failed');
                  setEmailStatusMessage(res.error || 'SMTP delivery failed');
                }
              }).catch(err => {
                setEmailSendingStatus('failed');
                setEmailStatusMessage(err.message || 'SMTP delivery failed');
              });

              showToast('Team member account linked & created successfully!', 'success');
              setIsLoading(false);
              setIsModalOpen(false);
              setEditingUser(null);
              setFormData({ username: '', display_name: '', role: defaultRole, password: '', leader_id: null, candidate_id: '', portal_link: '', is_on_leave: false, proxy_priority: 0, notification_email: '' });
              return;
            }
          } else if (authError.code === 'auth/weak-password') {
            message = 'Password should be at least 6 characters.';
          }
          showToast(message, 'error');
          setIsLoading(false);
          return;
        }
      } else {
        const baseEditUser: Record<string, any> = {
          ...editingUser,
          username: cleanUsername,
          display_name: formData.display_name.trim(),
          email: email,
          role: formData.role,
          leader_id: (formData.role === 'jpc_recruiter' || formData.role === 'jpc_compliance_person') ? (formData.leader_id || null) : null,
          candidate_id: formData.role === 'jpc_candidate' ? (formData.candidate_id || null) : null,
          is_on_leave: formData.is_on_leave || false,
        };
        if (formData.role === 'jpc_proxy') {
          baseEditUser.proxy_priority = formData.proxy_priority;
        } else {
          delete baseEditUser.proxy_priority;
        }
        if (formData.role === 'jpc_sales') {
          baseEditUser.sales_availability_status = editingUser?.sales_availability_status || 'Active';
        } else {
          delete baseEditUser.sales_availability_status;
        }
        if (formData.role === 'jpc_cs') {
          baseEditUser.profile_handling_access = formData.profile_handling_access || 'Day Shift';
        } else {
          delete baseEditUser.profile_handling_access;
        }
        const updatedUser = cleanUserForFirestore(baseEditUser);

        if (formData.role === 'jpc_candidate' && formData.candidate_id) {
          await setDoc(doc(db, 'jpc_candidates', formData.candidate_id), { 
            portal_link: formData.portal_link || null 
          }, { merge: true });
        }

        await setDoc(doc(db, 'jpc_users', String(updatedUser.id)), updatedUser);
        showToast('User updated', 'success');
      }

      setIsModalOpen(false);
      setEditingUser(null);
      setFormData({ username: '', display_name: '', role: defaultRole, password: '', leader_id: null, candidate_id: '', portal_link: '', is_on_leave: false, proxy_priority: 0, notification_email: '' });
    } catch (error) {
      console.error('Save user error:', error);
      showToast('Failed to save user', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAdminResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userToResetPassword || !newPassword) return;
    if (newPassword.length < 6) {
      showToast('Password must be at least 6 characters', 'error');
      return;
    }

    setIsResettingPassword(true);
    try {
      const { getAuth } = await import('firebase/auth');
      const auth = getAuth();
      const idToken = await auth.currentUser?.getIdToken();
      
      const response = await fetch('/api/admin/reset-user-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({
          targetUid: userToResetPassword.id,
          newPassword: newPassword
        })
      });

      const data = await response.json();
      if (response.ok) {
        showToast(`Password reset successfully for ${userToResetPassword.display_name}`, 'success');

        if (sendEmailOnReset) {
          const targetEmail = userToResetPassword.email || (userToResetPassword.username.includes('@') ? userToResetPassword.username : `${userToResetPassword.username}@placify-crm.com`);
          sendWelcomeEmail({
            to: targetEmail,
            displayName: userToResetPassword.display_name,
            username: userToResetPassword.username,
            email: targetEmail,
            password: newPassword,
            role: userToResetPassword.role,
            loginUrl: window.location.origin
          }).then(res => {
            if (res.success) {
              showToast(`Updated credentials emailed to ${targetEmail}!`, 'success');
            } else {
              showToast(`Password reset, but email failed: ${res.error || 'Check SMTP'}`, 'info');
            }
          }).catch(() => {});
        }

        setUserToResetPassword(null);
        setNewPassword('');
      } else {
        showToast(data.error || 'Failed to reset password', 'error');
      }
    } catch (error) {
      console.error('Reset password error:', error);
      showToast('Failed to reset password', 'error');
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleResendWelcomeEmail = async () => {
    if (!generatedPassword) return;
    const cleanUsername = formData.username.trim();
    const email = cleanUsername.includes('@') ? cleanUsername : `${cleanUsername}@placify-crm.com`;
    const targetRecipient = emailRecipient || (formData.notification_email?.trim()) || generatedEmail || email;
    setIsResendingEmail(true);
    setEmailSendingStatus('sending');
    setEmailStatusMessage('');
    try {
      const res = await sendWelcomeEmail({
        to: targetRecipient,
        displayName: formData.display_name.trim() || 'Team Member',
        username: cleanUsername,
        email: generatedEmail || email,
        password: generatedPassword,
        role: formData.role,
        loginUrl: window.location.origin
      });
      if (res.success) {
        setEmailSendingStatus('sent');
        setEmailStatusMessage(`Welcome email delivered via SMTP to ${targetRecipient}`);
        showToast(`Welcome email resent to ${targetRecipient}!`, 'success');
      } else {
        setEmailSendingStatus('failed');
        setEmailStatusMessage(res.error || 'SMTP delivery failed');
        showToast(res.error || 'Failed to send welcome email', 'error');
      }
    } catch (err: any) {
      setEmailSendingStatus('failed');
      setEmailStatusMessage(err.message || 'SMTP delivery failed');
      showToast('Failed to send welcome email', 'error');
    } finally {
      setIsResendingEmail(false);
    }
  };

  const handleManualSendWelcomeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userToSendWelcome || !manualSendEmailTarget || !manualSendPassword) {
      showToast('Please provide email and password', 'error');
      return;
    }
    setIsSendingManualWelcome(true);
    try {
      const res = await sendWelcomeEmail({
        to: manualSendEmailTarget.trim(),
        displayName: userToSendWelcome.display_name,
        username: userToSendWelcome.username,
        email: userToSendWelcome.email || manualSendEmailTarget.trim(),
        password: manualSendPassword,
        role: userToSendWelcome.role,
        loginUrl: window.location.origin
      });

      if (res.success) {
        showToast(`Welcome email sent via SMTP to ${manualSendEmailTarget.trim()}!`, 'success');
        setUserToSendWelcome(null);
        setManualSendEmailTarget('');
        setManualSendPassword('');
      } else {
        showToast(res.error || 'Failed to send welcome email', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to send welcome email', 'error');
    } finally {
      setIsSendingManualWelcome(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingUser) return;
    setIsLoading(true);
    try {
      const deletingId = String(deletingUser.id);
      const deletingName = deletingUser.display_name || deletingUser.username || deletingId;

      // 1. Archive deleted user info in jpc_settings/deleted_users so their name is never lost
      await archiveDeletedUser(deletingUser);

      // 2. Ensure any candidates assigned to this user preserve their display_name in previous_recruiters
      const affectedCandidates = candidates.filter(
        c =>
          String(c.assigned_recruiter) === deletingId ||
          (Array.isArray(c.previous_recruiters) && c.previous_recruiters.some(p => String(p.recruiter_id) === deletingId))
      );
      if (affectedCandidates.length > 0) {
        const nowIso = new Date().toISOString();
        const batch = writeBatch(db);
        affectedCandidates.forEach(c => {
          const existingPrev = Array.isArray(c.previous_recruiters) ? [...c.previous_recruiters] : [];
          const idx = existingPrev.findIndex(p => String(p.recruiter_id) === deletingId);
          if (idx >= 0) {
            existingPrev[idx] = {
              ...existingPrev[idx],
              recruiter_name: deletingName,
            };
          } else {
            existingPrev.push({
              recruiter_id: deletingId,
              recruiter_name: deletingName,
              assigned_at: c.recruiter_assigned_at || c.created_at || null,
              unassigned_at: nowIso,
              changed_by: user?.id ? String(user.id) : null,
            });
          }
          batch.update(doc(db, 'jpc_candidates', String(c.id)), {
            previous_recruiters: existingPrev,
          });
        });
        await batch.commit();
      }

      await deleteDoc(doc(db, 'jpc_users', deletingId));
      showToast('User removed', 'success');
      setDeletingUser(null);
    } catch (error) {
      console.error('Delete user error:', error);
      showToast('Failed to remove user', 'error');
    } finally {
      setIsLoading(false);
    }
  };

   const toggleLeaveStatus = async (targetUser: User) => {
    const isAdmin = user?.role === 'administrator' || user?.role === 'jpc_sysadmin' || user?.role === 'jpc_manager';
    const mohitUser = team.find(u => u.username === 'mohit.panchal' || u.email === 'mohit.panchal@auriic.co');
    const isFaiz = user?.role === 'jpc_cs' && (user.username === 'care' || String(user.display_name).toLowerCase().includes('faiz'));
    const isTL = (user?.role === 'jpc_marketing' && String(targetUser.leader_id) === String(user.id)) ||
                 (user?.role === 'jpc_cs' && String(targetUser.leader_id) === String(user.id)) ||
                 (isFaiz && mohitUser && (String(targetUser.leader_id) === String(mohitUser.id) || String(targetUser.leader_id) === String(user.id) || targetUser.id === mohitUser.id));

    if (!isAdmin && !isTL) {
      showToast('You do not have permission to manage leave for this user', 'error');
      return;
    }

    try {
      const hasActiveLeave = !!(targetUser.is_on_leave || targetUser.leave_start_date || targetUser.leave_end_date);
      
      if (!hasActiveLeave) {
        // Marking as on leave - open leave range modal
        setUserTakingLeave(targetUser);
        setLeaveStartDate(targetUser.leave_start_date || getEasternDate());
        setLeaveEndDate(targetUser.leave_end_date || targetUser.leave_return_date || getEasternDate());
        setIsLeaveModalOpen(true);
        return;
      }

      // Marking as back from leave (cancel leave)
      await updateDoc(doc(db, 'jpc_users', String(targetUser.id)), {
        is_on_leave: false,
        proxy_priority: 0,
        leave_start_date: null,
        leave_end_date: null,
        leave_return_date: null
      });

      // Synchronize live calendar availability slots
      await syncUserLeaveAvailability(String(targetUser.id), null, null, false);
      showToast(`${targetUser.display_name} is now back from leave. Availability restored.`, 'success');
    } catch (error) {
      console.error('Toggle leave error:', error);
      showToast('Failed to update leave status', 'error');
    }
  };

  const confirmLeaveStatus = async () => {
    if (!userTakingLeave || !leaveStartDate || !leaveEndDate) {
      showToast('Please select both Leave From and Leave To dates', 'error');
      return;
    }

    if (leaveStartDate > leaveEndDate) {
      showToast('Leave To date must be on or after Leave From date', 'error');
      return;
    }

    try {
      await updateDoc(doc(db, 'jpc_users', String(userTakingLeave.id)), {
        is_on_leave: true,
        leave_start_date: leaveStartDate,
        leave_end_date: leaveEndDate,
        leave_return_date: leaveEndDate
      });

      // Synchronize live calendar availability slots
      await syncUserLeaveAvailability(String(userTakingLeave.id), leaveStartDate, leaveEndDate, false);
      
      showToast(`${userTakingLeave.display_name} is now on leave (${formatLeavePeriod(leaveStartDate, leaveEndDate)})`, 'success');
      setIsLeaveModalOpen(false);
      setReassigningFrom(userTakingLeave);
    } catch (error) {
      console.error('Confirm leave error:', error);
      showToast('Failed to update leave status', 'error');
    }
  };

  const handleReassign = async () => {
    if (!reassigningFrom || !reassigningToId) return;
    
    setIsReassigning(true);
    try {
      const candidatesRef = collection(db, 'jpc_candidates');
      const q = query(candidatesRef, where('assigned_recruiter', '==', String(reassigningFrom.id)));
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        showToast('No candidates found assigned to this recruiter', 'info');
        setReassigningFrom(null);
        setReassigningToId('');
        return;
      }

      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      snapshot.docs.forEach((docSnap) => {
        const candData = docSnap.data() as Candidate;
        const existingPrev = Array.isArray(candData.previous_recruiters) ? candData.previous_recruiters : [];
        const updatedPrev = [
          ...existingPrev,
          {
            recruiter_id: String(reassigningFrom.id),
            recruiter_name: reassigningFrom.display_name || reassigningFrom.username || 'Previous Recruiter',
            assigned_at: candData.recruiter_assigned_at || candData.created_at || null,
            unassigned_at: nowIso,
            changed_by: user?.id ? String(user.id) : null
          }
        ];

        batch.update(docSnap.ref, {
          assigned_recruiter: String(reassigningToId),
          previous_recruiters: updatedPrev,
          recruiter_assigned_at: nowIso,
          updated_at: nowIso
        });
      });
      
      await batch.commit();
      
      showToast(`Successfully reassigned ${snapshot.size} candidates to ${team.find(u => String(u.id) === String(reassigningToId))?.display_name}`, 'success');
      setReassigningFrom(null);
      setReassigningToId('');
    } catch (error) {
      console.error('Reassign error:', error);
      showToast('Failed to reassign candidates', 'error');
    } finally {
      setIsReassigning(false);
    }
  };

  const resetDatabase = async () => {
    if (user?.role !== 'administrator') return;
    
    setIsLoading(true);
    try {
      const collectionsToClear = [
        'jpc_candidates',
        'jpc_payments',
        'jpc_promises',
        'jpc_qc_checklist',
        'jpc_followups',
        'jpc_activity_logs',
        'jpc_applications',
        'jpc_notifications',
        'jpc_report_logs',
        'jpc_resume_requests',
        'jpc_interviews'
      ];

      for (const collName of collectionsToClear) {
        const snapshot = await getDocs(collection(db, collName));
        
        // Process in batches of 500 to avoid Firestore limits
        const docs = snapshot.docs;
        for (let i = 0; i < docs.length; i += 500) {
          const batch = writeBatch(db);
          const chunk = docs.slice(i, i + 500);
          chunk.forEach((doc) => {
            batch.delete(doc.ref);
          });
          await batch.commit();
        }
        console.log(`Cleared collection: ${collName}`);
      }

      showToast('Database reset successfully. All data except team members has been removed.', 'success');
      setIsResetModalOpen(false);
    } catch (error) {
      console.error('Reset database error:', error);
      showToast('Failed to reset database. Check console for details.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const seedAllUsers = async () => {
    if (user?.role !== 'administrator') return;
    setIsLoading(true);

    const USERS_TO_CREATE = [
      { display_name: "Yash Pandya", email: "yash.pandya@auriic.co", password: "Auriic@1031", role: "jpc_sysadmin", username: "yash.pandya" },
      { display_name: "Faiz Ahmadi", email: "care@auriic.co", password: "Auriic@1031", role: "jpc_cs", username: "care" },
      { display_name: "Pritesh chauhan", email: "pritesh.chauhan@auriic.co", password: "Auriic@1031", role: "jpc_manager", username: "pritesh.chauhan" },
      { display_name: "Khushi Patel", email: "khushi.patel@auriic.co", password: "Kp@Auriic1301", role: "jpc_lead_gen", username: "khushi.patel" },
      { display_name: "Bharat Dhrangiya", email: "bharat.dhrangiya@auriic.co", password: "Bd@Auriic1301", role: "jpc_lead_gen", username: "bharat.dhrangiya" },
      { display_name: "Vakas Panja", email: "vakas.panja@auriic.co", password: "Vp@Auriic1301", role: "jpc_sales", username: "vakas.panja" },
      { display_name: "Tirth Bhatt", email: "tirth.bhatt@auriic.co", password: "Tb@Auriic1301", role: "jpc_sales", username: "tirth.bhatt" },
      { display_name: "Pratik Shah", email: "pratik.shah@auriic.co", password: "Ps@Auriic1301", role: "jpc_sales", username: "pratik.shah" },
      { display_name: "Tanya Bhalla", email: "tanyabhalla@auriic.co", password: "Tb@Auriic1301", role: "jpc_sales", username: "tanyabhalla" },
      { display_name: "Hemant Gokhale", email: "hemant.gokhale@auriic.co", password: "Hg@Auriic1301", role: "jpc_resume", username: "hemant.gokhale" },
      { display_name: "Nihal Khalyani", email: "nihal.khalyani@auriic.co", password: "Nk@Auriic1301", role: "jpc_resume", username: "nihal.khalyani" },
      { display_name: "Mohit Panchal", email: "mohit.panchal@auriic.co", password: "Mp@Auriic1301", role: "jpc_recruiter", username: "mohit.panchal" },
      { display_name: "Nikhil Sevak", email: "nikhil.sevak@auriic.co", password: "Ns@Auriic1301", role: "jpc_marketing", username: "nikhil.sevak" },
      { display_name: "Vansh Patel", email: "vansh.patel@auriic.co", password: "Vp@Auriic1301", role: "jpc_recruiter", username: "vansh.patel" },
      { display_name: "Siddharth Kamdar", email: "siddharth.kamdar@auriic.co", password: "Sk@Auriic1301", role: "jpc_recruiter", username: "siddharth.kamdar" },
      { display_name: "Deep Kansara", email: "deep.kansara@auriic.co", password: "Dk@Auriic1301", role: "jpc_recruiter", username: "deep.kansara" },
      { display_name: "Jay Unnarkar", email: "jay.unnarkar@auriic.co", password: "Ju@Auriic1301", role: "jpc_recruiter", username: "jay.unnarkar" },
      { display_name: "Aamin Padharshi", email: "aamin.padharshi@auriic.co", password: "Ap@Auriic1301", role: "jpc_recruiter", username: "aamin.padharshi" },
      { display_name: "Amir Khalyani", email: "amir.khalyani@auriic.co", password: "Ak@Auriic1301", role: "jpc_recruiter", username: "amir.khalyani" },
      { display_name: "Arman Parmar", email: "arman.parmar@auriic.co", password: "Ap@Auriic1301", role: "jpc_recruiter", username: "arman.parmar" },
      { display_name: "Romil Vadiya", email: "romil.vadiya@auriic.co", password: "Rv@Auriic1301", role: "jpc_recruiter", username: "romil.vadiya" },
      { display_name: "Manav Nagar", email: "manav.nagar@auriic.co", password: "Mn@Auriic1301", role: "jpc_recruiter", username: "manav.nagar" },
      { display_name: "Snohi Vairagi", email: "snohi.vairagi@auriic.co", password: "Sv@Auriic1301", role: "jpc_recruiter", username: "snohi.vairagi" },
      { display_name: "Janvi Mistry", email: "janvi.mistry@auriic.co", password: "Jm@Auriic1301", role: "jpc_recruiter", username: "janvi.mistry" },
      { display_name: "Payal Tiwari", email: "payal.tiwari@auriic.co", password: "Pt@Auriic1301", role: "jpc_recruiter", username: "payal.tiwari" },
      { display_name: "Aayushi Fichadiya", email: "aayushi.fichadiya@auriic.co", password: "Af@Auriic1301", role: "jpc_recruiter", username: "aayushi.fichadiya" },
      { display_name: "Madhavi Paneliya", email: "madhavi.paneliya@auriic.co", password: "Mp@Auriic1301", role: "jpc_recruiter", username: "madhavi.paneliya" },
      { display_name: "Disha Shrimali", email: "disha.shrimali@auriic.co", password: "Ds@Auriic1301", role: "jpc_recruiter", username: "disha.shrimali" },
      { display_name: "Avantika Gidhavani", email: "avantika.gidhavani@auriic.co", password: "Ag@Auriic1301", role: "jpc_recruiter", username: "avantika.gidhavani" },
      { display_name: "Rudra Rawal", email: "rudraksh.rawal@auriic.co", password: "Rr@Auriic1301", role: "jpc_proxy", username: "rudraksh.rawal" },
      { display_name: "Apoorva Indrekar", email: "apoorva.indrekar@auriic.co", password: "Ai@Auriic130", role: "jpc_sales", username: "apoorva.indrekar" }
    ];

    let createdCount = 0;
    const secondaryApp = initializeApp(firebaseConfig, 'SecondaryBatch' + Date.now());
    const secondaryAuth = getAuth(secondaryApp);

    for (const u of USERS_TO_CREATE) {
      if (team.some(t => t.email === u.email)) continue; // skip existing

      try {
        const { user: fUser } = await createUserWithEmailAndPassword(secondaryAuth, u.email, u.password);
        await updateProfile(fUser, { displayName: u.display_name });
        const newUser: User = {
          id: fUser.uid,
          username: u.username,
          display_name: u.display_name,
          email: u.email,
          role: u.role as UserRole,
          leader_id: null,
          candidate_id: null,
          created_at: new Date().toISOString(),
        };
        await setDoc(doc(db, 'jpc_users', String(newUser.id)), newUser);
        createdCount++;
        await secondarySignOut(secondaryAuth);
      } catch (e: any) {
        console.log(`Error creating ${u.email}:`, e.message);
      }
    }
    
    showToast(`Batch operation complete. Added ${createdCount} new users.`, 'success');
    setIsLoading(false);
  };

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-accent-blue/30 border-t-accent-blue rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Password Modal */}
      <AnimatePresence>
        {generatedPassword && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-secondary border border-border-primary rounded-2xl sm:rounded-3xl shadow-2xl max-w-md w-full max-h-[94vh] overflow-y-auto touch-scroll"
            >
              <div className="p-5 sm:p-8 text-center">
                <div className="w-16 h-16 bg-accent-green/10 rounded-full flex items-center justify-center mx-auto mb-6">
                  <ShieldCheck className="w-8 h-8 text-accent-green" />
                </div>
                <h3 className="text-2xl font-bold text-text-primary mb-2">Account Created!</h3>
                <p className="text-text-secondary mb-8">Share these credentials with the new team member. They can now log in directly.</p>
                
                <div className="space-y-4 mb-8">
                  <div className="p-4 bg-bg-tertiary rounded-2xl border border-border-primary text-left">
                    <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest mb-1">Login Email</p>
                    <p className="text-sm font-mono text-text-primary">{generatedEmail || (formData.username.includes('@') ? formData.username : `${formData.username}@placify-crm.com`)}</p>
                  </div>
                  <div className="p-4 bg-bg-tertiary rounded-2xl border border-border-primary text-left relative group">
                    <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest mb-1">Password</p>
                    <p className="text-sm font-mono text-text-primary">{generatedPassword}</p>
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(generatedPassword!);
                        showToast('Password copied!', 'success');
                      }}
                      className="absolute right-4 top-1/2 -translate-y-1/2 p-2 text-text-muted hover:text-accent-blue transition-colors"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Welcome Email Status Banner */}
                <div className="mb-6">
                  {emailSendingStatus === 'sending' && (
                    <div className="p-3.5 bg-accent-blue/10 border border-accent-blue/20 rounded-2xl flex items-center gap-3 text-left">
                      <Loader2 className="w-5 h-5 text-accent-blue animate-spin shrink-0" />
                      <div>
                        <p className="text-xs font-bold text-accent-blue">Sending Welcome Email via SMTP...</p>
                        <p className="text-[11px] text-accent-blue/80">Delivering credentials to {emailRecipient}</p>
                      </div>
                    </div>
                  )}
                  {emailSendingStatus === 'sent' && (
                    <div className="p-3.5 bg-accent-green/10 border border-accent-green/20 rounded-2xl flex items-start gap-3 text-left">
                      <CheckCircle2 className="w-5 h-5 text-accent-green shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-xs font-bold text-accent-green">Welcome Email Sent via SMTP!</p>
                        <p className="text-[11px] text-accent-green/80 mt-0.5">
                          Auriic Placify onboarding email with credentials delivered to <strong>{emailRecipient}</strong>.
                        </p>
                      </div>
                    </div>
                  )}
                  {emailSendingStatus === 'failed' && (
                    <div className="p-3.5 bg-accent-amber/10 border border-accent-amber/20 rounded-2xl flex items-start gap-3 text-left">
                      <AlertCircle className="w-5 h-5 text-accent-amber shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-xs font-bold text-accent-amber">Welcome Email Not Sent</p>
                        <p className="text-[11px] text-accent-amber/80 mt-0.5">
                          {emailStatusMessage || 'Could not connect to SMTP server. Verify SMTP configuration in settings.'}
                        </p>
                      </div>
                      <button
                        onClick={handleResendWelcomeEmail}
                        disabled={isResendingEmail}
                        className="px-2.5 py-1 text-[11px] font-bold bg-accent-amber/20 text-accent-amber rounded-lg hover:bg-accent-amber/30 transition-colors shrink-0"
                      >
                        Retry
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-3">
                  <button 
                    onClick={handleResendWelcomeEmail}
                    disabled={isResendingEmail}
                    className="w-full py-3.5 bg-accent-teal/15 text-accent-teal border border-accent-teal/30 font-bold rounded-2xl hover:bg-accent-teal/25 transition-all flex items-center justify-center gap-2"
                  >
                    {isResendingEmail ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending Welcome Email...</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-4 h-4" />
                        <span>Resend Welcome Email via SMTP</span>
                      </>
                    )}
                  </button>
                  <button 
                    onClick={() => {
                      const signupUrl = window.location.origin;
                      const email = generatedEmail || (formData.username.includes('@') ? formData.username : `${formData.username}@placify-crm.com`);
                      const message = `Hello, your account is ready!\n\nLogin at: ${signupUrl}\nEmail: ${email}\nPassword: ${generatedPassword}\n\nPlease change your password after logging in.`;
                      navigator.clipboard.writeText(message);
                      showToast('Full message copied to clipboard!', 'success');
                    }}
                    className="w-full py-4 bg-accent-blue text-white font-bold rounded-2xl hover:bg-accent-blue/90 transition-all shadow-lg shadow-accent-blue/20 flex items-center justify-center gap-2"
                  >
                    <Copy className="w-5 h-5" />
                    Copy Full Invite
                  </button>
                  <button 
                    onClick={() => {
                      setGeneratedPassword(null);
                      setGeneratedEmail(null);
                      setEmailSendingStatus('idle');
                      setEmailStatusMessage('');
                      setEmailRecipient('');
                    }}
                    className="w-full py-4 bg-bg-tertiary text-text-primary font-bold rounded-2xl hover:bg-bg-tertiary/80 transition-all"
                  >
                    Close
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-primary tracking-tight">Team & User Roles</h1>
          <p className="text-text-secondary mt-1">Manage team members, user roles, and sidebar access permissions.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {(user?.role === 'administrator' || user?.role === 'jpc_sysadmin') && (
            <button 
              onClick={() => setIsSMTPModalOpen(true)}
              className="flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 bg-accent-amber/10 text-accent-amber border border-accent-amber/20 text-sm sm:text-base font-bold rounded-2xl hover:bg-accent-amber/20 transition-all"
            >
              <Mail className="w-4 h-4 sm:w-5 sm:h-5" />
              SMTP Settings
            </button>
          )}
          {(user?.role === 'administrator' || user?.role === 'jpc_sysadmin') && (
            <button 
              onClick={seedAllUsers}
              className="flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 bg-accent-green/10 text-accent-green border border-accent-green/20 text-sm sm:text-base font-bold rounded-2xl hover:bg-accent-green/20 transition-all"
            >
              <Users className="w-4 h-4 sm:w-5 sm:h-5" />
              Sync CRM Users
            </button>
          )}
          {(user?.role === 'administrator' || user?.role === 'jpc_sysadmin') && (
            <button 
              onClick={() => setIsResetModalOpen(true)}
              className="flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 bg-accent-red/10 text-accent-red border border-accent-red/20 text-sm sm:text-base font-bold rounded-2xl hover:bg-accent-red/20 transition-all"
            >
              <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
              Reset Database
            </button>
          )}
          {(user?.role === 'administrator' || user?.role === 'jpc_sysadmin' || user?.role === 'jpc_manager') && (
            <button 
              onClick={() => {
                setEditingUser(null);
                setFormData({
                  username: '',
                  display_name: '',
                  role: 'jpc_sales',
                  password: '',
                  leader_id: null,
                  candidate_id: '',
                  portal_link: '',
                  is_on_leave: false, proxy_priority: 0,
                });
                setIsModalOpen(true);
              }}
              className="flex items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 bg-accent-blue text-white text-sm sm:text-base font-bold rounded-2xl hover:bg-accent-blue/90 transition-all shadow-lg shadow-accent-blue/20"
            >
              <UserPlus className="w-4 h-4 sm:w-5 sm:h-5" />
              Add Team Member
            </button>
          )}
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex border-b border-border-primary mb-8 gap-6 overflow-x-auto touch-scroll scrollbar-hide">
        {!isSpecialistOnly && (
          <button
            onClick={() => setActiveTab('members')}
            className={cn(
              "pb-4 px-1 text-sm font-bold tracking-tight border-b-2 transition-all flex items-center gap-2 whitespace-nowrap",
              activeTab === 'members'
                ? "border-accent-blue text-accent-blue"
                : "border-transparent text-text-secondary hover:text-text-primary"
            )}
          >
            <Users className="w-4 h-4" />
            <span>Team Members ({visibleTeam.length})</span>
          </button>
        )}
        {!isSpecialistOnly && user?.role !== 'jpc_marketing' && (
          <button
            onClick={() => setActiveTab('roles')}
            className={cn(
              "pb-4 px-1 text-sm font-bold tracking-tight border-b-2 transition-all flex items-center gap-2 whitespace-nowrap",
              activeTab === 'roles'
                ? "border-accent-blue text-accent-blue"
                : "border-transparent text-text-secondary hover:text-text-primary"
            )}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>User Roles & Access</span>
            <span className="px-1.5 py-0.5 bg-accent-blue/10 text-accent-blue rounded-md text-[10px] font-extrabold uppercase">
              {ROLES.length} Roles
            </span>
          </button>
        )}
        {!isSpecialistOnly && user?.role !== 'jpc_marketing' && (
          <button
            onClick={() => setActiveTab('round_robin')}
            className={cn(
              "pb-4 px-1 text-sm font-bold tracking-tight border-b-2 transition-all flex items-center gap-2 whitespace-nowrap",
              activeTab === 'round_robin'
                ? "border-accent-teal text-accent-teal"
                : "border-transparent text-text-secondary hover:text-text-primary"
            )}
          >
            <RotateCw className="w-4 h-4" />
            <span>Lead Round-Robin Rotation</span>
            <span className="px-1.5 py-0.5 bg-accent-teal/10 text-accent-teal rounded-md text-[10px] font-extrabold uppercase">
              Auto Sales
            </span>
          </button>
        )}
        {canViewTeamProfileDistribution(user) && (
          <button
            onClick={() => setActiveTab('marketing_profiles')}
            className={cn(
              "pb-4 px-1 text-sm font-bold tracking-tight border-b-2 transition-all flex items-center gap-2 whitespace-nowrap",
              activeTab === 'marketing_profiles'
                ? "border-accent-blue text-accent-blue"
                : "border-transparent text-text-secondary hover:text-text-primary"
            )}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Marketing Load Distribution</span>
            <span className="px-1.5 py-0.5 bg-accent-blue/10 text-accent-blue rounded-md text-[10px] font-extrabold uppercase">
              Live Stats
            </span>
          </button>
        )}
      </div>

      {!isSpecialistOnly && activeTab === 'members' ? (
        /* Role Groups */
        <div className="space-y-10">
          {ROLES.map((role) => {
            const roleMembers = visibleTeam.filter(u => u.role === role.value);
            if (roleMembers.length === 0) return null;

            return (
              <section key={role.value} className="space-y-4">
                <div className="flex items-center gap-3 px-2">
                  <role.icon className={cn("w-5 h-5", role.color)} />
                  <h2 className="text-lg font-bold text-text-primary tracking-tight">{role.label}</h2>
                  <span className="px-2 py-0.5 bg-bg-secondary border border-border-primary rounded-lg text-[10px] font-bold text-text-muted uppercase">
                    {roleMembers.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {roleMembers.map((member) => (
                    <motion.div
                      key={member.id}
                      layout
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-bg-secondary rounded-3xl border border-border-primary p-6 shadow-sm hover:shadow-md transition-all group relative"
                    >
                      <div className="flex items-start justify-between mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-bg-tertiary flex items-center justify-center text-text-secondary font-bold text-sm">
                          {member.display_name.split(' ').map(n => n[0]).join('')}
                        </div>
                        {canManage(member.role, member) && member.id !== user?.id && (
                          <div className="flex items-center gap-1">
                            <button 
                              onClick={() => {
                                setEditingUser(member);
                                setFormData({
                                  username: member.username,
                                  display_name: member.display_name,
                                  role: member.role,
                                  password: '',
                                  leader_id: member.leader_id || null,
                                  candidate_id: member.candidate_id || '',
                                  portal_link: '', 
                                  is_on_leave: member.is_on_leave || false,
                                  proxy_priority: member.proxy_priority || 0,
                                  profile_handling_access: (member.profile_handling_access as ProfileHandlingAccess) || 'Day Shift',
                                });
                                setIsModalOpen(true);
                              }}
                              className="p-2 text-text-muted hover:text-accent-blue transition-colors"
                              title="Edit User"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => {
                                setUserToResetPassword(member);
                                setNewPassword('');
                              }}
                              className="p-2 text-text-muted hover:text-accent-amber transition-colors"
                              title="Reset Password"
                            >
                              <Lock className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => {
                                setUserToSendWelcome(member);
                                setManualSendEmailTarget(member.email || (member.username.includes('@') ? member.username : `${member.username}@placify-crm.com`));
                                setManualSendPassword('');
                              }}
                              className="p-2 text-text-muted hover:text-accent-teal transition-colors"
                              title="Send Auriic Placify Welcome Email"
                            >
                              <Mail className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => setDeletingUser(member)}
                              className="p-2 text-text-muted hover:text-accent-red transition-colors"
                              title="Delete User"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div>
                        <h3 className="font-bold text-text-primary">{member.display_name}</h3>
                        <p className="text-xs text-text-muted mt-1">@{member.username}</p>
                        {(isUserEffectivelyOnLeave(member) || hasActiveOrFutureLeave(member)) && (
                          <div className="mt-2 px-3 py-2 bg-accent-red/5 border border-accent-red/10 rounded-xl space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <p className="text-[10px] font-black text-accent-red uppercase tracking-wider flex items-center gap-1 truncate">
                                <span>🌴</span>
                                <span>Leave: {formatLeavePeriod(member.leave_start_date, member.leave_end_date, member.leave_return_date)}</span>
                              </p>
                              <span className={cn(
                                "px-1.5 py-0.5 text-[8px] font-black rounded uppercase shrink-0",
                                isUserCurrentlyOnLeave(member) ? "bg-accent-red/10 text-accent-red" : "bg-accent-amber/10 text-accent-amber"
                              )}>
                                {isUserCurrentlyOnLeave(member) ? "On Leave" : "Scheduled"}
                              </span>
                            </div>
                          </div>
                        )}
                        {member.role === 'jpc_recruiter' && member.leader_id && (
                          <p className="text-[10px] font-bold text-accent-blue uppercase mt-2">
                            TL: {team.find(u => String(u.id) === String(member.leader_id))?.display_name || 'Unknown'}
                          </p>
                        )}
                        {member.role === 'jpc_compliance_person' && member.leader_id && (
                          <p className="text-[10px] font-bold text-accent-teal uppercase mt-2">
                            Compliance Head: {team.find(u => String(u.id) === String(member.leader_id))?.display_name || 'Unknown'}
                          </p>
                        )}
                        {member.role === 'jpc_cs' && (
                          <>
                            <p className="text-[10px] font-bold text-accent-teal uppercase mt-2">
                              Compliance Team: {team.filter(u => String(u.leader_id) === String(member.id)).length} Compliance Person{team.filter(u => String(u.leader_id) === String(member.id)).length === 1 ? '' : 's'}
                            </p>
                            <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                              {(() => {
                                const access = member.profile_handling_access || 'Day Shift';
                                if (access === 'Night Shift') {
                                  return (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-accent-purple bg-accent-purple/10 border border-accent-purple/20 px-2 py-0.5 rounded-md" title="Handles Night Shift Profiles only">
                                      <Moon className="w-3 h-3" /> Night Shift Profiles
                                    </span>
                                  );
                                }
                                if (access === 'All') {
                                  return (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-accent-teal bg-accent-teal/10 border border-accent-teal/20 px-2 py-0.5 rounded-md" title="Handles Day Shift & Night Shift Profiles">
                                      <Sparkles className="w-3 h-3" /> All Profiles
                                    </span>
                                  );
                                }
                                return (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-accent-blue bg-accent-blue/10 border border-accent-blue/20 px-2 py-0.5 rounded-md" title="Handles Day Shift Profiles only">
                                    <Sun className="w-3 h-3" /> Day Shift Profiles
                                  </span>
                                );
                              })()}
                            </div>
                          </>
                        )}
                        {member.role === 'jpc_marketing' && (
                          <p className="text-[10px] font-bold text-accent-green uppercase mt-2">
                            Cluster: {team.filter(u => String(u.leader_id) === String(member.id)).length} Recruiters
                          </p>
                        )}
                      </div>

                      <div className="mt-6 pt-6 border-t border-border-primary flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={cn("w-2 h-2 rounded-full", isUserEffectivelyOnLeave(member) ? "bg-accent-red" : "bg-accent-green")} />
                          <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest">
                            {isUserEffectivelyOnLeave(member) ? "On Leave" : "Active"}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {(() => {
                            const mohitUser = team.find(u => u.username === 'mohit.panchal' || u.email === 'mohit.panchal@auriic.co');
                            const isFaiz = user?.role === 'jpc_cs' && (user.username === 'care' || String(user.display_name).toLowerCase().includes('faiz'));
                            const isTL = (user?.role === 'jpc_marketing' && String(member.leader_id) === String(user.id)) ||
                                         (user?.role === 'jpc_cs' && String(member.leader_id) === String(user.id)) ||
                                         (isFaiz && mohitUser && (String(member.leader_id) === String(mohitUser.id) || String(member.leader_id) === String(user.id) || member.id === mohitUser.id));
                            const canToggle = user?.role === 'administrator' || user?.role === 'jpc_sysadmin' || isTL;
                            const hasLeave = hasActiveOrFutureLeave(member);
                            return canToggle && member.id !== user?.id && (
                              <div className="flex items-center gap-1.5">
                                {hasLeave && (
                                  <button
                                    onClick={() => {
                                      setUserTakingLeave(member);
                                      setLeaveStartDate(member.leave_start_date || getEasternDate());
                                      setLeaveEndDate(member.leave_end_date || member.leave_return_date || getEasternDate());
                                      setIsLeaveModalOpen(true);
                                    }}
                                    className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all bg-accent-blue/10 text-accent-blue hover:bg-accent-blue/20 flex items-center gap-1"
                                    title="Edit leave date range"
                                  >
                                    <Edit2 className="w-2.5 h-2.5" /> Edit Leave
                                  </button>
                                )}
                                <button
                                  onClick={() => toggleLeaveStatus(member)}
                                  className={cn(
                                    "px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all",
                                    hasLeave 
                                      ? "bg-accent-green/10 text-accent-green hover:bg-accent-green/20" 
                                      : "bg-accent-red/10 text-accent-red hover:bg-accent-red/20"
                                  )}
                                >
                                  {hasLeave ? "Mark Active" : "Mark Leave"}
                                </button>
                              </div>
                            );
                          })()}
                          <p className="text-[10px] text-text-muted">
                            Joined {new Date(member.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : !isSpecialistOnly && activeTab === 'roles' ? (
        <div className="space-y-10">
          {/* Auriic CRM Roles Section */}
          <section className="space-y-4">
            <div className="flex items-center gap-3 px-2">
              <div className="w-9 h-9 rounded-xl bg-accent-blue/10 border border-accent-blue/20 flex items-center justify-center text-accent-blue">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-text-primary tracking-tight">Auriic CRM Roles</h2>
                <p className="text-xs text-text-secondary">
                  Standard Auriic CRM roles with role-based sidebar navigation and permissions.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {ROLES.map((role) => {
                const count = team.filter(u => u.role === role.value).length;
                return (
                  <div
                    key={role.value}
                    className="bg-bg-secondary rounded-3xl border border-border-primary p-6 shadow-sm flex flex-col justify-between gap-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-10 h-10 rounded-2xl bg-bg-tertiary border border-border-primary flex items-center justify-center">
                            <role.icon className={cn("w-5 h-5", role.color)} />
                          </div>
                          <div>
                            <h3 className="font-bold text-text-primary">{role.label}</h3>
                            <p className="text-[11px] font-mono text-text-muted">{role.value}</p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 bg-bg-tertiary border border-border-primary rounded-xl text-xs font-bold text-text-primary">
                          {count} {count === 1 ? 'User' : 'Users'}
                        </span>
                      </div>
                      <p className="text-xs text-text-secondary leading-relaxed mb-4">
                        {role.description}
                      </p>
                      <div className="space-y-1.5">
                        <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Sidebar Access</p>
                        <div className="flex flex-wrap gap-1.5">
                          {role.sidebarModules.map((mod) => (
                            <span
                              key={mod}
                              className="px-2 py-0.5 bg-bg-tertiary text-text-secondary border border-border-primary rounded-lg text-[10px] font-bold"
                            >
                              {mod}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {canManage(role.value) && (
                      <button
                        onClick={() => {
                          setEditingUser(null);
                          setFormData({
                            username: '',
                            display_name: '',
                            role: role.value,
                            password: '',
                            leader_id: null,
                            candidate_id: '',
                            portal_link: '',
                            is_on_leave: false, proxy_priority: 0,
                          });
                          setIsModalOpen(true);
                        }}
                        className="w-full py-2.5 px-4 bg-bg-tertiary hover:bg-accent-blue/10 hover:text-accent-blue hover:border-accent-blue/25 text-text-primary border border-border-primary rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2"
                      >
                        <UserPlus className="w-4 h-4" />
                        Add {role.label}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : !isSpecialistOnly && activeTab === 'round_robin' ? (
        <LeadRoundRobinDashboard
          allUsers={team}
          isAdminOrManager={user?.role === 'administrator' || user?.role === 'jpc_sysadmin' || user?.role === 'jpc_manager'}
        />
      ) : canViewTeamProfileDistribution(user) ? (
        <MarketingProfileDashboard
          team={team}
          candidates={candidates}
          onReassignClick={(recruiter) => {
            setReassigningFrom(recruiter);
          }}
          currentUser={user}
        />
      ) : null}

      {/* Modal */}
      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)}
        title={editingUser ? 'Edit Team Member' : 'Add Team Member'}
      >
        <form onSubmit={handleSave} className="space-y-6">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Display Name</label>
              <input 
                type="text" 
                required
                value={formData.display_name}
                onChange={e => setFormData({...formData, display_name: e.target.value})}
                placeholder="e.g. John Doe"
                className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Username / Email</label>
              <input 
                type="text" 
                required
                value={formData.username}
                onChange={e => setFormData({...formData, username: e.target.value})}
                placeholder="e.g. johndoe@example.com"
                className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
              />
            </div>
            {!editingUser && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-muted uppercase tracking-widest flex items-center justify-between">
                  <span>Gmail ID / Welcome Email</span>
                  <span className="text-[10px] text-text-muted font-normal lowercase">(Optional if username is an email)</span>
                </label>
                <input 
                  type="email" 
                  value={formData.notification_email || ''}
                  onChange={e => setFormData({...formData, notification_email: e.target.value})}
                  placeholder="e.g. member@gmail.com"
                  className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
                />
                <p className="text-[11px] text-text-muted">
                  A welcome email from <strong>Auriic Placify</strong> containing login ID &amp; password will be sent to this Gmail ID via SMTP upon account creation.
                </p>
              </div>
            )}
            {!editingUser && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Password</label>
                <input 
                  type="password" 
                  required
                  value={formData.password}
                  onChange={e => setFormData({...formData, password: e.target.value})}
                  placeholder="••••••••"
                  className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Role</label>
              <select 
                value={formData.role}
                onChange={e => setFormData({...formData, role: e.target.value as UserRole, leader_id: null})}
                className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
              >
                {ROLES.map(r => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>
            {formData.role === 'jpc_candidate' && (
              <div className="space-y-4 pt-2 border-t border-border-primary">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Candidate ID (Optional)</label>
                  <input 
                    type="text" 
                    value={formData.candidate_id}
                    onChange={e => setFormData({...formData, candidate_id: e.target.value})}
                    placeholder="e.g. CAND-123"
                    className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
                  />
                  <p className="text-[10px] text-text-muted italic px-1">Link this user to a specific candidate profile.</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Email Portal Link</label>
                  <div className="flex gap-2">
                    <input 
                      type="url" 
                      value={formData.portal_link}
                      onChange={e => setFormData({...formData, portal_link: e.target.value})}
                      placeholder="https://portal.example.com"
                      className="flex-1 bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    if (!formData.display_name) {
                      showToast('Please enter candidate name first', 'error');
                      return;
                    }
                    try {
                      // Find sysadmin
                      const sysadmins = team.filter(u => u.role === 'jpc_sysadmin' || u.role === 'administrator');
                      if (sysadmins.length === 0) {
                        showToast('No System Admin found to receive request', 'error');
                        return;
                      }

                      for (const admin of sysadmins) {
                        const notifId = generateId();
                        await setDoc(doc(db, 'jpc_notifications', notifId), {
                          id: notifId,
                          recipient_id: admin.id,
                          sender_id: user?.id || null,
                          type: 'system_alert',
                          message: `ACCESS REQUEST: Generate portal access for candidate ${formData.display_name}`,
                          read: false,
                          created_at: new Date().toISOString()
                        });
                      }
                      showToast('Access request sent to System Admin', 'success');
                    } catch (error) {
                      console.error('Request error:', error);
                      showToast('Failed to send request', 'error');
                    }
                  }}
                  className="w-full py-2 px-4 bg-accent-amber/10 text-accent-amber border border-accent-amber/20 rounded-xl font-bold text-xs hover:bg-accent-amber/20 transition-all flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  Generate Access Request
                </button>
              </div>
            )}
            {formData.role === 'jpc_recruiter' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Marketing Leader (TL)</label>
                <select 
                  value={formData.leader_id || ''}
                  onChange={e => setFormData({...formData, leader_id: e.target.value})}
                  className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
                  required
                >
                  <option value="">Select Marketing Leader</option>
                  {team.filter(u => u.role === 'jpc_marketing').map(u => (
                    <option key={u.id} value={u.id}>{u.display_name}</option>
                  ))}
                </select>
              </div>
            )}
            {formData.role === 'jpc_proxy' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-muted uppercase tracking-widest">
                  {isInterviewProxyTerminologyHidden() ? 'Specialist Priority' : 'Proxy Priority (Lower number = higher priority)'}
                </label>
                <input 
                  type="number" 
                  value={formData.proxy_priority}
                  onChange={e => setFormData({...formData, proxy_priority: parseInt(e.target.value) || 0})}
                  placeholder="e.g. 1"
                  className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
                />
                <p className="text-[10px] text-text-muted italic px-1">
                  {isInterviewProxyTerminologyHidden() ? 'Sets tie-breaker priority for automated selection (1 is highest).' : 'Sets tie-breaker priority for automated proxy selection (1 is highest).'}
                </p>
              </div>
            )}
            {formData.role === 'jpc_compliance_person' && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Compliance Head (Leader)</label>
                <select 
                  value={formData.leader_id || ''}
                  onChange={e => setFormData({...formData, leader_id: e.target.value})}
                  className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
                  required
                >
                  <option value="">Select Compliance Head</option>
                  {team.filter(u => u.role === 'jpc_cs').map(u => (
                    <option key={u.id} value={u.id}>{u.display_name}</option>
                  ))}
                </select>
              </div>
            )}
            {formData.role === 'jpc_cs' && (
              <div className="space-y-3 p-4 bg-bg-secondary/70 border border-border-primary rounded-2xl">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-text-muted uppercase tracking-widest flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-accent-teal" />
                    Profile Handling Access
                  </label>
                  <span className="text-[10px] font-bold text-accent-teal uppercase tracking-wider bg-accent-teal/10 px-2 py-0.5 rounded-md border border-accent-teal/20">
                    Compliance Head
                  </span>
                </div>
                <p className="text-[11px] text-text-muted leading-relaxed">
                  Control which candidate profiles this Compliance Head can view, manage, and process across the CRM.
                </p>

                <div className="space-y-2 pt-1">
                  {[
                    {
                      value: 'Day Shift' as ProfileHandlingAccess,
                      label: 'Day Shift Profiles',
                      desc: 'Access to view and manage only Day Shift candidate profiles.',
                      icon: Sun,
                      badgeColor: 'text-accent-blue',
                      activeClass: 'border-accent-blue bg-accent-blue/10 text-accent-blue',
                    },
                    {
                      value: 'Night Shift' as ProfileHandlingAccess,
                      label: 'Night Shift Profiles',
                      desc: 'Access to view and manage only Night Shift candidate profiles.',
                      icon: Moon,
                      badgeColor: 'text-accent-purple',
                      activeClass: 'border-accent-purple bg-accent-purple/10 text-accent-purple',
                    },
                    {
                      value: 'All' as ProfileHandlingAccess,
                      label: 'All Profiles',
                      desc: 'Access to view and manage both Day Shift and Night Shift candidate profiles.',
                      icon: Sparkles,
                      badgeColor: 'text-accent-teal',
                      activeClass: 'border-accent-teal bg-accent-teal/10 text-accent-teal',
                    },
                  ].map((option) => {
                    const OptionIcon = option.icon;
                    const isSelected = (formData.profile_handling_access || 'Day Shift') === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setFormData({ ...formData, profile_handling_access: option.value })}
                        className={cn(
                          "w-full flex items-start gap-3 p-3 rounded-xl border text-left transition-all",
                          isSelected
                            ? cn("border-2", option.activeClass, "shadow-sm")
                            : "border-border-primary bg-bg-tertiary/50 hover:bg-bg-tertiary hover:border-border-secondary"
                        )}
                      >
                        <div className={cn(
                          "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-colors",
                          isSelected ? "bg-bg-primary" : "bg-bg-tertiary"
                        )}>
                          <OptionIcon className={cn("w-4 h-4", option.badgeColor)} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className={cn("text-xs font-bold", isSelected ? "text-text-primary" : "text-text-secondary")}>
                              {option.label}
                            </span>
                            <div className={cn(
                              "w-4 h-4 rounded-full border flex items-center justify-center transition-all",
                              isSelected ? "border-accent-blue bg-accent-blue text-white" : "border-border-primary"
                            )}>
                              {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </div>
                          </div>
                          <p className="text-[11px] text-text-muted mt-0.5 leading-snug">
                            {option.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <button 
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="flex-1 py-3 bg-bg-tertiary text-text-primary font-bold rounded-xl hover:bg-bg-tertiary/80 transition-all"
            >
              Cancel
            </button>
            <button 
              type="submit"
              className="flex-1 py-3 bg-accent-blue text-white font-bold rounded-xl hover:bg-accent-blue/90 transition-all shadow-lg shadow-accent-blue/20"
            >
              {editingUser ? 'Save Changes' : 'Add Member'}
            </button>
          </div>
        </form>
      </Modal>

      <SMTPConfigModal 
        isOpen={isSMTPModalOpen} 
        onClose={() => setIsSMTPModalOpen(false)}
      />

      {/* Password Reset Modal */}
      <Modal
        isOpen={!!userToResetPassword}
        onClose={() => {
          if (!isResettingPassword) {
            setUserToResetPassword(null);
            setNewPassword('');
          }
        }}
        title={`Reset Password: ${userToResetPassword?.display_name}`}
      >
        <form onSubmit={handleAdminResetPassword} className="space-y-6">
          <div className="p-4 bg-accent-amber/10 border border-accent-amber/20 rounded-2xl flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-accent-amber shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-accent-amber">Security Action</p>
              <p className="text-xs text-accent-amber/80 mt-1">
                This will immediately change the password for <strong>{userToResetPassword?.username}</strong>. 
                They will need to use this new password for their next login.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-text-muted uppercase tracking-widest">New Password</label>
            <div className="relative">
              <input 
                type="text" 
                required
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="Enter new 6+ digit password"
                className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors pr-12"
                minLength={6}
              />
              <button
                type="button"
                onClick={() => {
                  const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
                  let retVal = "";
                  for (let i = 0; i < 10; ++i) {
                    retVal += charset.charAt(Math.floor(Math.random() * charset.length));
                  }
                  setNewPassword(retVal);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-text-muted hover:text-accent-blue transition-colors"
                title="Generate Password"
              >
                <TrendingUp className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="pt-1">
            <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-text-secondary select-none">
              <input 
                type="checkbox" 
                checked={sendEmailOnReset}
                onChange={e => setSendEmailOnReset(e.target.checked)}
                className="w-4 h-4 rounded text-accent-blue focus:ring-accent-blue"
              />
              <span>Send updated credentials to <strong>{userToResetPassword?.email || userToResetPassword?.username}</strong> via welcome email</span>
            </label>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setUserToResetPassword(null)}
              className="flex-1 py-3 bg-bg-tertiary text-text-primary font-bold rounded-xl hover:bg-bg-tertiary/80 transition-all"
              disabled={isResettingPassword}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isResettingPassword || !newPassword || newPassword.length < 6}
              className="flex-1 py-3 bg-accent-amber text-white font-bold rounded-xl hover:bg-accent-amber/90 transition-all shadow-lg shadow-accent-amber/20 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isResettingPassword ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              Update Password
            </button>
          </div>
        </form>
      </Modal>

      {/* Send Auriic Placify Welcome Email Modal for Existing Member */}
      <Modal
        isOpen={!!userToSendWelcome}
        onClose={() => {
          if (!isSendingManualWelcome) {
            setUserToSendWelcome(null);
            setManualSendEmailTarget('');
            setManualSendPassword('');
          }
        }}
        title={`Send Welcome Email: ${userToSendWelcome?.display_name}`}
      >
        <form onSubmit={handleManualSendWelcomeEmail} className="space-y-6">
          <div className="p-4 bg-accent-teal/10 border border-accent-teal/20 rounded-2xl flex items-start gap-3">
            <Mail className="w-5 h-5 text-accent-teal shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-accent-teal">Auriic Placify Welcome Email</p>
              <p className="text-xs text-accent-teal/80 mt-1">
                This will send a branded welcome email via SMTP containing their login ID and password.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Recipient Email / Gmail ID</label>
              <input 
                type="email" 
                required
                value={manualSendEmailTarget}
                onChange={e => setManualSendEmailTarget(e.target.value)}
                placeholder="e.g. member@gmail.com"
                className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Password to Send in Email</label>
              <div className="relative">
                <input 
                  type="text" 
                  required
                  value={manualSendPassword}
                  onChange={e => setManualSendPassword(e.target.value)}
                  placeholder="Enter current or temporary password"
                  className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors pr-12"
                />
                <button
                  type="button"
                  onClick={() => {
                    const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
                    let retVal = "";
                    for (let i = 0; i < 10; ++i) {
                      retVal += charset.charAt(Math.floor(Math.random() * charset.length));
                    }
                    setManualSendPassword(retVal);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-text-muted hover:text-accent-blue transition-colors"
                  title="Generate Password"
                >
                  <TrendingUp className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              disabled={isSendingManualWelcome}
              onClick={() => setUserToSendWelcome(null)}
              className="flex-1 py-3 bg-bg-tertiary text-text-primary font-bold rounded-xl hover:bg-bg-tertiary/80 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSendingManualWelcome || !manualSendEmailTarget || !manualSendPassword}
              className="flex-1 py-3 bg-accent-teal text-white font-bold rounded-xl hover:bg-accent-teal/90 transition-all shadow-lg shadow-accent-teal/20 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSendingManualWelcome ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending Email...</span>
                </>
              ) : (
                <>
                  <Mail className="w-4 h-4" />
                  <span>Send Welcome Email</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!deletingUser}
        onClose={() => setDeletingUser(null)}
        title="Confirm Deletion"
      >
        <div className="space-y-6">
          <div className="flex items-center gap-4 p-4 bg-accent-red/10 border border-accent-red/20 rounded-2xl">
            <div className="w-12 h-12 bg-accent-red/20 rounded-full flex items-center justify-center text-accent-red">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="font-bold text-text-primary text-lg">Remove Team Member?</p>
              <p className="text-sm text-text-secondary">
                Are you sure you want to remove <span className="font-bold text-text-primary">{deletingUser?.display_name}</span>? This action cannot be undone.
              </p>
            </div>
          </div>

          <div className="flex gap-3">
            <button 
              onClick={() => setDeletingUser(null)}
              className="flex-1 py-3 bg-bg-tertiary text-text-primary font-bold rounded-xl hover:bg-bg-tertiary/80 transition-all"
            >
              Cancel
            </button>
            <button 
              onClick={handleDelete}
              className="flex-1 py-3 bg-accent-red text-white font-bold rounded-xl hover:bg-accent-red/90 transition-all shadow-lg shadow-accent-red/20"
            >
              Remove Member
            </button>
          </div>
        </div>
      </Modal>

      {/* Leave Date Range Modal */}
      <Modal
        isOpen={isLeaveModalOpen}
        onClose={() => setIsLeaveModalOpen(false)}
        title="Mark Leave Period (EST)"
      >
        <div className="space-y-6">
          <div className="p-4 bg-accent-amber/10 border border-accent-amber/20 rounded-2xl">
            <p className="text-sm text-text-primary">
              Specify leave duration for <span className="font-bold">{userTakingLeave?.display_name}</span>. Availability and calendar schedules will update automatically in America/New_York (EST).
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Leave From</label>
              <input 
                type="date"
                value={leaveStartDate}
                onChange={e => setLeaveStartDate(e.target.value)}
                className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Leave To</label>
              <input 
                type="date"
                value={leaveEndDate}
                min={leaveStartDate || undefined}
                onChange={e => setLeaveEndDate(e.target.value)}
                className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
              />
            </div>
          </div>

          <div className="flex gap-3">
            <button 
              onClick={() => setIsLeaveModalOpen(false)}
              className="flex-1 py-3 bg-bg-tertiary text-text-primary font-bold rounded-xl hover:bg-bg-tertiary/80 transition-all"
            >
              Cancel
            </button>
            <button 
              onClick={confirmLeaveStatus}
              disabled={!leaveStartDate || !leaveEndDate}
              className="flex-1 py-3 bg-accent-blue text-white font-bold rounded-xl hover:bg-accent-blue/90 transition-all shadow-lg shadow-accent-blue/20 disabled:opacity-50 disabled:shadow-none"
            >
              Confirm Leave
            </button>
          </div>
        </div>
      </Modal>

      {/* Reassign Candidates Modal */}
      <Modal
        isOpen={!!reassigningFrom}
        onClose={() => setReassigningFrom(null)}
        title="Reassign Candidates"
      >
        <div className="space-y-6">
          <div className="p-4 bg-accent-blue/10 border border-accent-blue/20 rounded-2xl">
            <p className="text-sm text-text-primary">
              <span className="font-bold">{reassigningFrom?.display_name}</span> is now on leave. 
              Would you like to reassign their currently assigned candidates to another team member?
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-text-muted uppercase tracking-widest">Target Recruiter</label>
            <select 
              value={reassigningToId}
              onChange={e => setReassigningToId(e.target.value)}
              className="w-full bg-bg-tertiary border border-border-primary rounded-xl px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-accent-blue transition-colors"
            >
              <option value="">Select Target Recruiter</option>
              {team
                .filter(u => 
                  u.role === 'jpc_recruiter' && 
                  u.id !== reassigningFrom?.id && 
                  !isUserEffectivelyOnLeave(u) &&
                  (() => {
                    const mohitUser = team.find(l => l.username === 'mohit.panchal' || l.email === 'mohit.panchal@auriic.co');
                    const isFaiz = user?.role === 'jpc_cs' && (user.username === 'care' || String(user.display_name).toLowerCase().includes('faiz'));
                    if (isFaiz && mohitUser) {
                      return String(u.leader_id) === String(mohitUser.id) || String(u.leader_id) === String(user.id);
                    }
                    return user?.role !== 'jpc_marketing' || String(u.leader_id) === String(user.id);
                  })()
                )
                .map(u => (
                  <option key={u.id} value={u.id}>{u.display_name}</option>
                ))
              }
            </select>
            <p className="text-[10px] text-text-muted italic px-1">Candidates will be transferred immediately.</p>
          </div>

          <div className="flex gap-3">
            <button 
              onClick={() => {
                setReassigningFrom(null);
                setReassigningToId('');
              }}
              className="flex-1 py-3 bg-bg-tertiary text-text-primary font-bold rounded-xl hover:bg-bg-tertiary/80 transition-all"
              disabled={isReassigning}
            >
              Skip
            </button>
            <button 
              onClick={handleReassign}
              disabled={!reassigningToId || isReassigning}
              className="flex-1 py-3 bg-accent-blue text-white font-bold rounded-xl hover:bg-accent-blue/90 transition-all shadow-lg shadow-accent-blue/20 disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-2"
            >
              {isReassigning && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              Reassign Now
            </button>
          </div>
        </div>
      </Modal>

      {/* Database Reset Confirmation Modal */}
      <Modal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        title="CRITICAL: Reset Database"
      >
        <div className="space-y-6">
          <div className="flex items-center gap-4 p-4 bg-accent-red/10 border border-accent-red/20 rounded-2xl">
            <div className="w-12 h-12 bg-accent-red/20 rounded-full flex items-center justify-center text-accent-red">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="font-bold text-text-primary text-lg">Wipe All Data?</p>
              <p className="text-sm text-text-secondary">
                This will delete <span className="font-bold text-text-primary">ALL</span> candidates, interviews, logs, and payments. 
                Only team members will be kept. This action is <span className="font-bold text-accent-red underline">IRREVERSIBLE</span>.
              </p>
            </div>
          </div>

          <div className="p-4 bg-bg-tertiary rounded-2xl border border-border-primary">
            <p className="text-xs text-text-muted font-medium">The following will be deleted:</p>
            <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
              {['Candidates', 'Interviews', 'Activity Logs', 'Payments', 'Promises', 'Follow-ups', 'Notifications', 'Applications', 'Resume Requests'].map(item => (
                <li key={item} className="text-[10px] text-text-secondary flex items-center gap-1.5">
                  <div className="w-1 h-1 rounded-full bg-text-muted" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex gap-3">
            <button 
              onClick={() => setIsResetModalOpen(false)}
              className="flex-1 py-3 bg-bg-tertiary text-text-primary font-bold rounded-xl hover:bg-bg-tertiary/80 transition-all"
            >
              Cancel
            </button>
            <button 
              onClick={resetDatabase}
              className="flex-1 py-3 bg-accent-red text-white font-bold rounded-xl hover:bg-accent-red/90 transition-all shadow-lg shadow-accent-red/20"
            >
              Yes, Reset Everything
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
