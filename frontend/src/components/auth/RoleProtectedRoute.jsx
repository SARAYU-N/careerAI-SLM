import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * A wrapper component that protects routes based on user roles.
 * 
 * @param {Object} props
 * @param {React.ReactNode} props.children - The component to render if authorized
 * @param {Array<string>} props.allowedRoles - List of roles that can access this route
 */
const RoleProtectedRoute = ({ children, allowedRoles }) => {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Redirect to login but save the current location they were trying to go to
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    // Role not authorized, redirect to home or unauthorized page
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
};

// Specialized Route Wrappers
export const AdminRoute = ({ children }) => (
  <RoleProtectedRoute allowedRoles={['admin']}>{children}</RoleProtectedRoute>
);

export const RecruiterRoute = ({ children }) => (
  <RoleProtectedRoute allowedRoles={['admin', 'recruiter']}>{children}</RoleProtectedRoute>
);

export const MentorRoute = ({ children }) => (
  <RoleProtectedRoute allowedRoles={['admin', 'mentor']}>{children}</RoleProtectedRoute>
);

export const CandidateRoute = ({ children }) => (
  <RoleProtectedRoute allowedRoles={['admin', 'candidate', 'recruiter', 'mentor']}>{children}</RoleProtectedRoute>
);

export default RoleProtectedRoute;
