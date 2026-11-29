import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type AuthResponse, type LoginInput } from '@labelflow/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button, Field, InlineError, Input } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/stores/auth';
import { AuthLayout } from './AuthLayout';

export const LoginPage = () => {
  const { status, setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const login = useMutation({
    mutationFn: (v: LoginInput) => api.post<AuthResponse>('/auth/login', v),
    onSuccess: (s) => {
      setSession(s);
      navigate(from, { replace: true });
    },
  });
  if (status === 'authenticated') return <Navigate to={from} replace />;
  return (
    <AuthLayout title="Sign in" subtitle="Welcome back to LabelFlow.">
      <form className="space-y-4" onSubmit={form.handleSubmit((v) => login.mutate(v))} noValidate>
        <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
        </Field>
        <Field label="Password" htmlFor="password" error={form.formState.errors.password?.message}>
          <Input id="password" type="password" autoComplete="current-password" {...form.register('password')} />
        </Field>
        <InlineError error={login.error} />
        <Button type="submit" className="w-full" loading={login.isPending}>
          Sign in
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        New to LabelFlow?{' '}
        <Link to="/register" className="text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
};
