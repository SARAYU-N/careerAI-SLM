import React, { createContext, useState, useContext, useEffect } from 'react';
import { flushSync } from 'react-dom';
import axios from 'axios';

const AuthContext = createContext(null);

// Registered at module scope so it is in place before any component mounts.
// A useEffect-based interceptor fires AFTER children's effects, causing the
// first NotificationBell poll (fired on its own mount effect) to go out with
// no Authorization header and return 401.
axios.interceptors.request.use((config) => {
  const t = localStorage.getItem('access_token');
  if (t) {
    config.headers['Authorization'] = `Bearer ${t}`;
  } else {
    delete config.headers['Authorization'];
  }
  return config;
});

const buildUser = (data, emailFallback) => ({
  user_id: data.user_id,
  email: data.email || emailFallback,
  full_name: data.full_name,
  role: data.role,
  must_change_password: !!data.must_change_password,
  employee_id: data.employee_id || null,
  department_id: data.department_id || null,
  manager_id: data.manager_id || null,
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Initialize auth by validating the stored token against the server.
  // Reading from localStorage alone would serve stale data (e.g. after an admin edits a name).
  useEffect(() => {
    const storedToken = localStorage.getItem('access_token');
    if (!storedToken) {
      setLoading(false);
      return;
    }
    setToken(storedToken);
    axios.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
    axios.get('/api/auth/me')
      .then(res => {
        const fresh = buildUser(res.data);
        localStorage.setItem('user', JSON.stringify(fresh));
        setUser(fresh);
      })
      .catch(() => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('user');
        delete axios.defaults.headers.common['Authorization'];
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const register = async (email, password, fullName, role = 'candidate') => {
    try {
      setError(null);
      const response = await axios.post('/api/auth/register', {
        email,
        password,
        full_name: fullName,
        role,
      });

      const { access_token, user_id, full_name, role: registeredRole, must_change_password } = response.data;
      const nextUser = buildUser({
        user_id,
        email,
        full_name,
        role: registeredRole,
        must_change_password,
      }, email);

      localStorage.setItem('access_token', access_token);
      localStorage.setItem('user', JSON.stringify(nextUser));
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;

      setToken(access_token);
      setUser(nextUser);

      return { success: true, must_change_password: !!must_change_password };
    } catch (err) {
      const message = err.response?.data?.detail || 'Registration failed';
      setError(message);
      return { success: false, error: message };
    }
  };

  const login = async (email, password) => {
    try {
      setError(null);
      const response = await axios.post('/api/auth/login', {
        email,
        password,
      });

      const { access_token, user_id, full_name, role, must_change_password } = response.data;
      const nextUser = buildUser({
        user_id,
        email,
        full_name,
        role,
        must_change_password,
      }, email);

      localStorage.setItem('access_token', access_token);
      localStorage.setItem('user', JSON.stringify(nextUser));
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;

      // flushSync forces React to commit the state update synchronously before
      // login() returns. Without this, navigate() in LoginPage fires while the
      // route guards still see the old state (user=null), causing a blank-page
      // redirect loop on the admin → employee login transition.
      flushSync(() => {
        setToken(access_token);
        setUser(nextUser);
      });

      return { success: true, role, must_change_password: !!must_change_password };
    } catch (err) {
      const message = err.response?.data?.detail || 'Login failed';
      setError(message);
      return { success: false, error: message };
    }
  };

  const logout = async () => {
    try {
      if (token) {
        await axios.post('/api/auth/logout', {}, {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        });
      }
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      localStorage.removeItem('access_token');
      localStorage.removeItem('user');
      delete axios.defaults.headers.common['Authorization'];
      setToken(null);
      setUser(null);
    }
  };

  const refreshUser = async () => {
    try {
      const res = await axios.get('/api/auth/me');
      const fresh = buildUser(res.data);
      localStorage.setItem('user', JSON.stringify(fresh));
      setUser(fresh);
      return { success: true, user: fresh };
    } catch (err) {
      return { success: false };
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    try {
      setError(null);
      await axios.post(
        '/api/auth/change-password',
        {
          current_password: currentPassword,
          new_password: newPassword,
        },
        {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        }
      );
      return { success: true };
    } catch (err) {
      const message = err.response?.data?.detail || 'Failed to change password';
      setError(message);
      return { success: false, error: message };
    }
  };

  const requestPasswordOtp = async () => {
    try {
      setError(null);
      const res = await axios.post('/api/auth/password-otp', { purpose: 'password_change' });
      return { success: true, data: res.data };
    } catch (err) {
      const message = err.response?.data?.detail || 'Failed to send verification code';
      setError(message);
      return { success: false, error: message };
    }
  };

  const changePasswordWithOtp = async ({ otp, newPassword, currentPassword }) => {
    try {
      setError(null);
      await axios.post('/api/auth/change-password-otp', {
        otp,
        new_password: newPassword,
        current_password: currentPassword || undefined,
      });
      const next = user ? { ...user, must_change_password: false } : user;
      if (next) {
        localStorage.setItem('user', JSON.stringify(next));
        flushSync(() => setUser(next));
      }
      return { success: true };
    } catch (err) {
      const message = err.response?.data?.detail || 'Failed to change password';
      setError(message);
      return { success: false, error: message };
    }
  };

  const forgotPassword = async (email) => {
    try {
      setError(null);
      const res = await axios.post('/api/auth/forgot-password', { email });
      return { success: true, data: res.data };
    } catch (err) {
      const message = err.response?.data?.detail || 'Failed to send verification code';
      setError(message);
      return { success: false, error: message };
    }
  };

  const resetPasswordWithOtp = async ({ email, otp, newPassword }) => {
    try {
      setError(null);
      await axios.post('/api/auth/reset-password', {
        email,
        otp,
        new_password: newPassword,
      });
      return { success: true };
    } catch (err) {
      const message = err.response?.data?.detail || 'Failed to reset password';
      setError(message);
      return { success: false, error: message };
    }
  };

  const isAuthenticated = !!token && !!user;
  const mustChangePassword = !!user?.must_change_password;

  const value = {
    user,
    token,
    loading,
    error,
    isAuthenticated,
    mustChangePassword,
    register,
    login,
    logout,
    changePassword,
    requestPasswordOtp,
    changePasswordWithOtp,
    forgotPassword,
    resetPasswordWithOtp,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
