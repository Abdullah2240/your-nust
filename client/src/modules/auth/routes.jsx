import { lazy } from 'react';

const SignIn = lazy(() => import('./SignIn.jsx'));
const SignUp = lazy(() => import('./SignUp.jsx'));
const VerifyEmail = lazy(() => import('./VerifyEmail.jsx'));
const ForgotPassword = lazy(() => import('./ForgotPassword.jsx'));
const ResetPassword = lazy(() => import('./ResetPassword.jsx'));

export const routes = [
  { path: '/signin', element: <SignIn /> },
  { path: '/signup', element: <SignUp /> },
  { path: '/verify-email', element: <VerifyEmail /> },
  { path: '/forgot-password', element: <ForgotPassword /> },
  { path: '/reset-password', element: <ResetPassword /> },
];
