import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Input } from '../components/ui/input';
import { Button } from '../components/ui/button';
import { Lock, Mail, AlertCircle, Activity } from 'lucide-react';

const LOGIN_BG = "https://static.prod-images.emergentagent.com/jobs/aec04244-50b1-46a4-9f84-1e971299fcc0/images/6fa07fce7a3e9ab1349d028db0e82b8df4204ab20f3695b2625c7dee8435a524.png";

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const result = await login(email, password);
    if (!result.success) setError(result.error);
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center relative overflow-hidden" data-testid="login-page">
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${LOGIN_BG})` }}
      />
      <div className="absolute inset-0 bg-black/65" />

      <div className="relative z-10 w-full max-w-md mx-4">
        <div className="backdrop-blur-xl bg-black/50 border border-white/10 p-8 rounded-sm">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 bg-white/10 border border-white/20 flex items-center justify-center rounded-sm">
              <Activity className="w-5 h-5 text-[#00E676]" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight font-['Chivo']" data-testid="login-title">
                TRADE COMMUNITY
              </h1>
              <p className="text-xs text-[#8B8B96] tracking-[0.2em] uppercase font-mono">
                AI Agent Control Panel
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 text-[#FF2A2A] text-sm bg-[#FF2A2A]/10 border border-[#FF2A2A]/20 p-3 rounded-sm" data-testid="login-error">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase tracking-[0.2em] font-medium text-[#8B8B96]">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#52525B]" />
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@tradebot.com"
                  className="pl-10 bg-white/5 border-white/10 text-white placeholder:text-[#52525B] focus:ring-2 focus:ring-white focus:border-transparent rounded-sm h-11"
                  required
                  data-testid="login-email-input"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase tracking-[0.2em] font-medium text-[#8B8B96]">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#52525B]" />
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="********"
                  className="pl-10 bg-white/5 border-white/10 text-white placeholder:text-[#52525B] focus:ring-2 focus:ring-white focus:border-transparent rounded-sm h-11"
                  required
                  data-testid="login-password-input"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className="w-full bg-white text-black hover:bg-gray-200 font-semibold rounded-sm h-11 transition-all duration-150"
              data-testid="login-submit-btn"
            >
              {submitting ? 'Connecting...' : 'Access Panel'}
            </Button>
          </form>

          <div className="mt-6 pt-4 border-t border-white/5">
            <p className="text-[10px] text-[#52525B] text-center tracking-wider uppercase">
              Autonomous Trading Agent System v1.0
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
