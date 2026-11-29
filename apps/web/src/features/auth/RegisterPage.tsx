import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, type AuthResponse, type RegisterInput } from '@labelflow/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Button, Field, InlineError, Input, LoadingState, RoleBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/stores/auth';
import type { Role } from '@labelflow/shared';
import { AuthLayout } from './AuthLayout';

interface InvitePreview {
  email: string;
  role: Role;
  organizationName: string;
  userExists: boolean;
}

export const RegisterPage = () => {
  const { token } = useParams();
  const { status, setSession, setMemberships, setOrg } = useAuth();
  const navigate = useNavigate();
  const invite = useQuery({ queryKey: ['invite', token], queryFn: () => api.get<InvitePreview>(`/invitations/${token}`), enabled: !!token, retry: false });
  const form = useForm<RegisterInput>({ resolver: zodResolver(registerSchema), values: invite.data ? { name: '', password: '', email: invite.data.email, inviteToken: token } : undefined });
  const register = useMutation({
    mutationFn: (v: RegisterInput) => api.post<AuthResponse>('/auth/register', { ...v, inviteToken: token, organizationName: v.organizationName || undefined }),
    onSuccess: (s) => {
      setSession(s);
      navigate('/', { replace: true });
    },
  });
  const accept = useMutation({
    mutationFn: () => api.post<{ organizationId: string }>(`/invitations/${token}/accept`),
    onSuccess: async (r) => {
      const me = await api.get<{ memberships: AuthResponse['memberships'] }>('/auth/me');
      setMemberships(me.memberships);
      setOrg(r.organizationId);
      navigate('/', { replace: true });
    },
  });

  if (token && invite.isLoading) return <LoadingState />;
  if (token && invite.isError)
    return (
      <AuthLayout title="Invitation unavailable" subtitle="This invitation link is invalid, expired or already used.">
        <Link to="/login" className="text-brand hover:underline">
          Go to sign in
        </Link>
      </AuthLayout>
    );

  if (token && invite.data && status === 'authenticated')
    return (
      <AuthLayout title={`Join ${invite.data.organizationName}`} subtitle={`You were invited as ${invite.data.email}.`}>
        <div className="mb-4">
          <RoleBadge role={invite.data.role} />
        </div>
        <InlineError error={accept.error} />
        <Button className="mt-4 w-full" loading={accept.isPending} onClick={() => accept.mutate()}>
          Accept invitation
        </Button>
      </AuthLayout>
    );
  if (token && invite.data?.userExists && status !== 'authenticated') return <Navigate to="/login" state={{ from: `/invite/${token}` }} replace />;
  if (!token && status === 'authenticated') return <Navigate to="/" replace />;

  const e = form.formState.errors;
  return (
    <AuthLayout
      title={invite.data ? `Join ${invite.data.organizationName}` : 'Create your account'}
      subtitle={invite.data ? 'Create an account to accept your invitation.' : 'You will be the admin of a new organization.'}
    >
      <form className="space-y-4" onSubmit={form.handleSubmit((v) => register.mutate(v))} noValidate>
        <Field label="Full name" htmlFor="name" error={e.name?.message}>
          <Input id="name" autoComplete="name" {...form.register('name')} />
        </Field>
        <Field label="Email" htmlFor="email" error={e.email?.message}>
          <Input id="email" type="email" autoComplete="email" readOnly={!!invite.data} {...form.register('email')} />
        </Field>
        <Field label="Password" htmlFor="password" error={e.password?.message} hint="At least 8 characters with a letter and a number">
          <Input id="password" type="password" autoComplete="new-password" {...form.register('password')} />
        </Field>
        {!invite.data && (
          <Field label="Organization name" htmlFor="org" error={e.organizationName?.message} hint="Optional — you can rename it later">
            <Input id="org" {...form.register('organizationName')} />
          </Field>
        )}
        <InlineError error={register.error} />
        <Button type="submit" className="w-full" loading={register.isPending}>
          Create account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="text-brand hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
};
