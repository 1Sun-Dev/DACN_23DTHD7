import { useContext } from 'react';
import { AuthContext } from '../context/authContextInstance';

/**
 * Custom hook sử dụng AuthContext
 */
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default useAuth;
