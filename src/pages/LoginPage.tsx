import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useTheme } from '../contexts/ThemeContext';
import { Eye, EyeOff, Loader2, AlertCircle, Sun, Moon } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login, resetPassword } = useAuth();
  const { showToast } = useToast();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  
  const [isLoading, setIsLoading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  
  const [errors, setErrors] = useState({
    email: '',
    password: '',
    general: ''
  });

  const validateForm = () => {
    let isValid = true;
    const newErrors = { email: '', password: '', general: '' };

    if (!formData.email) {
      newErrors.email = 'Email address is required';
      isValid = false;
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
      isValid = false;
    }

    if (!isResetting && !formData.password) {
      newErrors.password = 'Password is required';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({ email: '', password: '', general: '' });
    
    if (!validateForm()) return;

    setIsLoading(true);
    try {
      if (isResetting) {
        await resetPassword(formData.email);
        showToast('Password reset instructions have been sent to your email.', 'success');
        setIsResetting(false);
      } else {
        await login(formData.email, formData.password);
        showToast('Successfully signed in', 'success');
      }
    } catch (error: any) {
      console.warn('Auth error:', error.message);
      let message = 'An unexpected error occurred. Please try again.';
      
      if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        message = 'Invalid email or password.';
      } else if (error.code === 'auth/too-many-requests') {
        message = 'Too many failed attempts. Please try again later.';
      }
      
      setErrors(prev => ({ ...prev, general: message }));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={`min-h-screen w-full flex flex-col justify-center items-center font-sans relative overflow-hidden p-4 sm:p-8 transition-colors duration-200 ${
        isDark ? 'bg-[#09090B] text-zinc-50' : 'bg-[#F8FAFC] text-zinc-900'
      }`}
    >
      {/* Theme Toggle Button */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className={`fixed top-4 right-4 sm:top-6 sm:right-6 z-20 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer focus:outline-none focus:ring-2 ${
          isDark
            ? 'bg-zinc-900/90 border-zinc-700 text-zinc-100 hover:bg-zinc-800 hover:border-zinc-500 focus:ring-[#14B8A6]/40 shadow-lg shadow-black/40'
            : 'bg-white/95 border-zinc-300 text-zinc-800 hover:bg-zinc-100 hover:border-zinc-400 focus:ring-[#0F7664]/30 shadow-sm'
        }`}
      >
        {isDark ? (
          <>
            <Sun className="w-4 h-4 text-amber-400" />
            <span>Light Mode</span>
          </>
        ) : (
          <>
            <Moon className="w-4 h-4 text-slate-700" />
            <span>Dark Mode</span>
          </>
        )}
      </button>

      {/* Modern ambient background glows */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div
          className={`absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full blur-[110px] ${
            isDark ? 'bg-[#14B8A6]/15' : 'bg-[#0F7664]/10'
          }`}
        />
        <div
          className={`absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full blur-[110px] ${
            isDark ? 'bg-purple-500/15' : 'bg-purple-500/10'
          }`}
        />
      </div>
      
      {/* Brand Logos */}
      <div className="relative z-10 mb-8 md:mb-10 flex items-center justify-center gap-3 md:gap-5">
        <img 
          src={isDark 
            ? "https://auriic.co/wp-content/uploads/2026/04/Auriic-logo-Header.webp" 
            : "https://auriic.co/wp-content/uploads/2026/05/Auriic_dark_Logo.webp"
          } 
          alt="Auriic Logo" 
          className="h-10 md:h-14 w-auto object-contain drop-shadow-sm"
        />
        <div className={`font-light text-xl md:text-2xl mt-1 ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
          ✕
        </div>
        <img 
          src="/placify-logo.webp" 
          alt="Placify Logo" 
          className={`h-8 md:h-10 w-auto object-contain drop-shadow-sm ${!isDark ? 'invert' : ''}`}
        />
      </div>

        {/* Main Card */}
        <div
          className={`relative z-10 w-full max-w-[420px] backdrop-blur-2xl rounded-3xl border p-8 sm:p-10 transition-colors ${
            isDark
              ? 'bg-[#18181B]/95 border-zinc-700/80 shadow-[0_20px_50px_rgba(0,0,0,0.55)]'
              : 'bg-white/95 border-zinc-200 shadow-[0_12px_40px_rgba(15,23,42,0.08)]'
          }`}
        >
          
          <div className="mb-8 text-center sm:text-left">
            <h1 className={`text-2xl sm:text-3xl font-bold tracking-tight ${isDark ? 'text-zinc-50' : 'text-zinc-900'}`}>
              {isResetting ? 'Reset password' : 'Sign in to Placify'}
            </h1>
            <p className={`text-sm sm:text-base mt-2 ${isDark ? 'text-zinc-300' : 'text-zinc-600'}`}>
              {isResetting 
                ? 'Enter your email and we\'ll send you instructions.' 
                : 'Welcome back! Please enter your details.'}
            </p>
          </div>

          {errors.general && (
            <div
              className={`mb-6 p-4 rounded-2xl flex items-start gap-3 text-sm border ${
                isDark
                  ? 'bg-red-500/15 border-red-500/40 text-red-300'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <p>{errors.general}</p>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="space-y-5"
            style={{ colorScheme: isDark ? 'dark' : 'light' }}
            noValidate
          >
            {/* Email Field */}
            <div className="space-y-2">
              <label
                htmlFor="email"
                className={`block text-sm font-semibold ml-1 ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}
              >
                Email Address
              </label>
              <input 
                id="email"
                type="email" 
                value={formData.email}
                onChange={e => {
                  setFormData({...formData, email: e.target.value});
                  if (errors.email) setErrors({...errors, email: ''});
                }}
                placeholder="name@company.com"
                className={`w-full rounded-2xl px-4 py-3.5 text-[15px] border transition-all focus:outline-none ${
                  isDark
                    ? `bg-zinc-800/95 text-zinc-50 placeholder:text-zinc-400 ${
                        errors.email
                          ? 'border-red-500 focus:border-red-400 focus:ring-4 focus:ring-red-500/25'
                          : 'border-zinc-600 hover:border-zinc-500 focus:bg-zinc-900 focus:border-[#14B8A6] focus:ring-4 focus:ring-[#14B8A6]/25'
                      }`
                    : `bg-zinc-50 text-zinc-900 placeholder:text-zinc-500 ${
                        errors.email
                          ? 'border-red-500 focus:border-red-600 focus:ring-4 focus:ring-red-500/20'
                          : 'border-zinc-300 hover:border-zinc-400 focus:bg-white focus:border-[#0F7664] focus:ring-4 focus:ring-[#0F7664]/20'
                      }`
                }`}
              />
              {errors.email && (
                <p className={`text-sm mt-1 ml-1 ${isDark ? 'text-red-400' : 'text-red-600'}`}>{errors.email}</p>
              )}
            </div>

            {/* Password Field */}
            {!isResetting && (
              <div className="space-y-2">
                <label
                  htmlFor="password"
                  className={`block text-sm font-semibold ml-1 ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}
                >
                  Password
                </label>
                <div className="relative">
                  <input 
                    id="password"
                    type={showPassword ? "text" : "password"} 
                    value={formData.password}
                    onChange={e => {
                      setFormData({...formData, password: e.target.value});
                      if (errors.password) setErrors({...errors, password: ''});
                    }}
                    placeholder="••••••••"
                    className={`w-full rounded-2xl px-4 py-3.5 pr-12 text-[15px] border transition-all focus:outline-none ${
                      isDark
                        ? `bg-zinc-800/95 text-zinc-50 placeholder:text-zinc-400 ${
                            errors.password
                              ? 'border-red-500 focus:border-red-400 focus:ring-4 focus:ring-red-500/25'
                              : 'border-zinc-600 hover:border-zinc-500 focus:bg-zinc-900 focus:border-[#14B8A6] focus:ring-4 focus:ring-[#14B8A6]/25'
                          }`
                        : `bg-zinc-50 text-zinc-900 placeholder:text-zinc-500 ${
                            errors.password
                              ? 'border-red-500 focus:border-red-600 focus:ring-4 focus:ring-red-500/20'
                              : 'border-zinc-300 hover:border-zinc-400 focus:bg-white focus:border-[#0F7664] focus:ring-4 focus:ring-[#0F7664]/20'
                          }`
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className={`absolute right-4 top-1/2 -translate-y-1/2 focus:outline-none transition-colors cursor-pointer ${
                      isDark ? 'text-zinc-400 hover:text-zinc-100' : 'text-zinc-500 hover:text-zinc-900'
                    }`}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {errors.password && (
                  <p className={`text-sm mt-1 ml-1 ${isDark ? 'text-red-400' : 'text-red-600'}`}>{errors.password}</p>
                )}
              </div>
            )}

            {/* Remember Me & Forgot Password */}
            {!isResetting && (
              <div className="flex items-center justify-between pt-2 px-1">
                <label className="flex items-center gap-2.5 cursor-pointer group">
                  <div className="relative flex items-center">
                    <input 
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="peer sr-only"
                    />
                    <div
                      className={`w-5 h-5 rounded-md border-2 transition-all flex items-center justify-center peer-focus-visible:ring-2 ${
                        isDark
                          ? 'bg-zinc-800 border-zinc-500 group-hover:border-[#14B8A6] peer-checked:bg-[#0F7664] peer-checked:border-[#14B8A6] peer-focus-visible:ring-[#14B8A6]/40'
                          : 'bg-white border-zinc-400 group-hover:border-[#0F7664] peer-checked:bg-[#0F7664] peer-checked:border-[#0F7664] peer-focus-visible:ring-[#0F7664]/30'
                      }`}
                    >
                      <svg className="w-3.5 h-3.5 text-white opacity-0 peer-checked:opacity-100 transition-opacity" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                  </div>
                  <span
                    className={`text-[15px] transition-colors ${
                      isDark ? 'text-zinc-300 group-hover:text-zinc-50' : 'text-zinc-600 group-hover:text-zinc-900'
                    }`}
                  >
                    Remember me
                  </span>
                </label>
                
                <button 
                  type="button"
                  onClick={() => {
                    setIsResetting(true);
                    setErrors({ email: '', password: '', general: '' });
                  }}
                  className={`text-[15px] font-semibold transition-colors cursor-pointer ${
                    isDark ? 'text-[#2DD4BF] hover:text-[#5EEAD4]' : 'text-[#0F7664] hover:text-[#115E59]'
                  }`}
                >
                  Forgot password?
                </button>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center py-3.5 px-4 bg-gradient-to-r from-[#0F7664] to-[#0D9488] hover:from-[#115E59] hover:to-[#0F7664] active:scale-[0.98] text-white text-[15px] font-bold rounded-2xl transition-all focus:outline-none focus:ring-4 focus:ring-[#14B8A6]/30 shadow-lg shadow-[#0F7664]/25 disabled:opacity-70 disabled:cursor-not-allowed mt-6 cursor-pointer"
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <span>{isResetting ? 'Send reset link' : 'Sign in'}</span>
              )}
            </button>
          </form>

          {isResetting && (
            <div className="mt-8 text-center">
              <button 
                onClick={() => {
                  setIsResetting(false);
                  setErrors({ email: '', password: '', general: '' });
                }}
                className={`text-[15px] font-semibold transition-colors cursor-pointer ${
                  isDark ? 'text-zinc-300 hover:text-zinc-50' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Back to log in
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="relative z-10 mt-10 text-center">
          <p className={`text-[13px] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            © {new Date().getFullYear()} Placify CRM. All rights reserved.
          </p>
        </div>
    </div>
  );
};
