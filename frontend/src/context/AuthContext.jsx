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
        const fresh = {
          user_id: res.data.user_id,
          email: res.data.email,
          full_name: res.data.full_name,
          role: res.data.role,
          employee_id: res.data.employee_id || null,
          department_id: res.data.department_id || null,
          manager_id: res.data.manager_id || null,
        };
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
      
      const { access_token, user_id, full_name, role: registeredRole } = response.data;
      
      // Store auth data
      localStorage.setItem('access_token', access_token);
      localStorage.setItem('user', JSON.stringify({
        user_id,
        email,
        full_name,
        role: registeredRole
      }));
      
      // Set axios header
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;
      
      setToken(access_token);
      setUser({ user_id, email, full_name, role: registeredRole });
      
      return { success: true };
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
      
      const { access_token, user_id, full_name, role } = response.data;
      
      // Store auth data
      localStorage.setItem('access_token', access_token);
      localStorage.setItem('user', JSON.stringify({
        user_id,
        email,
        full_name,
        role
      }));
      
      // Set axios header
      axios.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;

      // flushSync forces React to commit the state update synchronously before
      // login() returns. Without this, navigate() in LoginPage fires while the
      // route guards still see the old state (user=null), causing a blank-page
      // redirect loop on the admin → employee login transition.
      flushSync(() => {
        setToken(access_token);
        setUser({ user_id, email, full_name, role });
      });

      return { success: true, role };
    } catch (err) {
      const message = err.response?.data?.detail || 'Login failed';
      setError(message);
      return { success: false, error: message };
    }
  };

  const logout = async () => {
    try {
      // Call logout endpoint if needed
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
      // Clear local storage
      localStorage.removeItem('access_token');
      localStorage.removeItem('user');
      
      // Clear axios header
      delete axios.defaults.headers.common['Authorization'];
      
      setToken(null);
      setUser(null);
    }
  };

  const refreshUser = async () => {
    try {
      const res = await axios.get('/api/auth/me');
      const fresh = {
        user_id: res.data.user_id,
        email: res.data.email,
        full_name: res.data.full_name,
        role: res.data.role,
        employee_id: res.data.employee_id || null,
        department_id: res.data.department_id || null,
        manager_id: res.data.manager_id || null,
      };
      localStorage.setItem('user', JSON.stringify(fresh));
      setUser(fresh);
      return { success: true };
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

  const isAuthenticated = !!token && !!user;

  const value = {
    user,
    token,
    loading,
    error,
    isAuthenticated,
    register,
    login,
    logout,
    changePassword,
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
