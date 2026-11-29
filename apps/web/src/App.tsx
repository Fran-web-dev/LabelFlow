import { useEffect } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { Toaster } from './components/ui';
import { LoginPage } from './features/auth/LoginPage';
import { RegisterPage } from './features/auth/RegisterPage';
import { RequireAuth } from './features/auth/RequireAuth';
import { AnalyticsPage } from './features/analytics/AnalyticsPage';
import { OverviewPage } from './features/dashboard/OverviewPage';
import { DatasetDetailPage } from './features/datasets/DatasetDetailPage';
import { DatasetsPage } from './features/datasets/DatasetsPage';
import { OrganizationsPage } from './features/organizations/OrganizationsPage';
import { ProjectDetailPage } from './features/projects/ProjectDetailPage';
import { ProjectsPage } from './features/projects/ProjectsPage';
import { ReviewsPage } from './features/reviews/ReviewsPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { AnnotatePage } from './features/tasks/AnnotatePage';
import { TasksPage } from './features/tasks/TasksPage';
import { TeamPage } from './features/team/TeamPage';
import { refreshSession } from './lib/api';
import { SESSION_HINT_KEY, useAuth } from './stores/auth';

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/invite/:token', element: <RegisterPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <OverviewPage />, handle: { title: 'Overview' } },
          { path: 'organizations', element: <OrganizationsPage />, handle: { title: 'Organizations' } },
          { path: 'projects', element: <ProjectsPage />, handle: { title: 'Projects' } },
          { path: 'projects/:id', element: <ProjectDetailPage />, handle: { title: 'Project' } },
          { path: 'datasets', element: <DatasetsPage />, handle: { title: 'Datasets' } },
          { path: 'datasets/:id', element: <DatasetDetailPage />, handle: { title: 'Dataset' } },
          { path: 'tasks', element: <TasksPage />, handle: { title: 'Annotation Tasks' } },
          { path: 'tasks/:id', element: <AnnotatePage mode="annotate" />, handle: { title: 'Annotate' } },
          { path: 'reviews', element: <ReviewsPage />, handle: { title: 'Reviews' } },
          { path: 'reviews/:id', element: <AnnotatePage mode="review" />, handle: { title: 'Review' } },
          { path: 'analytics', element: <AnalyticsPage />, handle: { title: 'Analytics' } },
          { path: 'team', element: <TeamPage />, handle: { title: 'Team' } },
          { path: 'settings', element: <SettingsPage />, handle: { title: 'Settings' } },
        ],
      },
    ],
  },
]);

export const App = () => {
  useEffect(() => {
    if (!localStorage.getItem(SESSION_HINT_KEY)) return useAuth.getState().clear();
    void refreshSession().then((ok) => {
      if (!ok) useAuth.getState().clear();
    });
  }, []);
  return (
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>
  );
};
