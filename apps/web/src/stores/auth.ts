import type { MembershipDto, UserDto } from '@labelflow/shared';
import { create } from 'zustand';

const ORG_KEY = 'labelflow.orgId';
/** Non-secret hint that a refresh cookie may exist, so anonymous visits skip a guaranteed-401 refresh. */
export const SESSION_HINT_KEY = 'labelflow.session';

interface AuthState {
  status: 'loading' | 'authenticated' | 'anonymous';
  accessToken: string | null;
  user: UserDto | null;
  memberships: MembershipDto[];
  orgId: string | null;
  setSession: (s: { accessToken: string; user: UserDto; memberships: MembershipDto[] }) => void;
  setMemberships: (m: MembershipDto[]) => void;
  setUser: (u: UserDto) => void;
  setOrg: (id: string) => void;
  clear: () => void;
}

const pickOrg = (memberships: MembershipDto[], preferred: string | null) =>
  memberships.find((m) => m.organizationId === preferred)?.organizationId ?? memberships[0]?.organizationId ?? null;

export const useAuth = create<AuthState>((set, get) => ({
  status: 'loading',
  accessToken: null,
  user: null,
  memberships: [],
  orgId: localStorage.getItem(ORG_KEY),
  setSession: ({ accessToken, user, memberships }) => {
    const orgId = pickOrg(memberships, get().orgId);
    if (orgId) localStorage.setItem(ORG_KEY, orgId);
    localStorage.setItem(SESSION_HINT_KEY, '1');
    set({ status: 'authenticated', accessToken, user, memberships, orgId });
  },
  setMemberships: (memberships) => {
    const orgId = pickOrg(memberships, get().orgId);
    if (orgId) localStorage.setItem(ORG_KEY, orgId);
    set({ memberships, orgId });
  },
  setUser: (user) => set({ user }),
  setOrg: (id) => {
    localStorage.setItem(ORG_KEY, id);
    set({ orgId: id });
  },
  clear: () => {
    localStorage.removeItem(SESSION_HINT_KEY);
    set({ status: 'anonymous', accessToken: null, user: null, memberships: [] });
  },
}));

export const useRole = () => {
  const { memberships, orgId } = useAuth();
  return memberships.find((m) => m.organizationId === orgId)?.role ?? null;
};

export const useCurrentOrg = () => {
  const { memberships, orgId } = useAuth();
  return memberships.find((m) => m.organizationId === orgId) ?? null;
};
