import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import axios from 'axios';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Switch } from '../components/ui/switch';
import { Badge } from '../components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from '../components/ui/dialog';
import { Radio, Plus, Trash2, Wifi, WifiOff, Phone, ShieldCheck, KeyRound, Loader2, CheckCircle, AlertCircle, ArrowRight, Users } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function TelegramPage() {
  const { token } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newAccount, setNewAccount] = useState({ phone_number: '', api_id: '', api_hash: '', display_name: '', session_string: '' });

  // Verification flow state
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false);
  const [verifyAccountId, setVerifyAccountId] = useState(null);
  const [verifyPhone, setVerifyPhone] = useState('');
  const [verifyStep, setVerifyStep] = useState('idle'); // idle | sending | code_sent | verifying | 2fa_required | verifying_2fa | connected | error
  const [verifyCode, setVerifyCode] = useState('');
  const [verify2FA, setVerify2FA] = useState('');
  const [verifyMessage, setVerifyMessage] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);

  const headers = { Authorization: `Bearer ${token}` };

  const fetchAccounts = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/telegram/accounts`, { headers });
      setAccounts(data);
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  useEffect(() => { fetchAccounts(); }, [fetchAccounts]);

  const addAccount = async () => {
    try {
      const payload = { ...newAccount };
      if (!payload.session_string) delete payload.session_string;
      await axios.post(`${API}/telegram/accounts`, payload, { headers });
      setNewAccount({ phone_number: '', api_id: '', api_hash: '', display_name: '', session_string: '' });
      setShowAdd(false);
      fetchAccounts();
    } catch (e) {
      console.error(e);
    }
  };

  const deleteAccount = async (id) => {
    if (!window.confirm('Bu hesabi silmek istediginize emin misiniz?')) return;
    try {
      await axios.delete(`${API}/telegram/accounts/${id}`, { headers });
      fetchAccounts();
    } catch (e) {
      console.error(e);
    }
  };

  const toggleAccount = async (id) => {
    try {
      await axios.post(`${API}/telegram/accounts/${id}/toggle`, {}, { headers });
      fetchAccounts();
    } catch (e) {
      console.error(e);
    }
  };

  // ── Verification Flow ────────────────────────────────────

  const startConnect = (acc) => {
    setVerifyAccountId(acc._id);
    setVerifyPhone(acc.phone_number);
    setVerifyCode('');
    setVerify2FA('');
    setVerifyMessage('');

    if (acc.session_string) {
      // Has session, try direct connect
      setVerifyStep('sending');
      setVerifyDialogOpen(true);
      directConnect(acc._id);
    } else {
      // Need phone verification - open dialog immediately
      setVerifyStep('idle');
      setVerifyDialogOpen(true);
    }
  };

  const directConnect = async (accountId) => {
    setVerifyLoading(true);
    try {
      const { data } = await axios.post(`${API}/telegram/accounts/${accountId}/connect`, {}, { headers });
      handleVerifyResponse(data);
    } catch (e) {
      setVerifyStep('error');
      setVerifyMessage(e.response?.data?.detail || e.message);
    }
    setVerifyLoading(false);
  };

  const sendCode = async () => {
    setVerifyLoading(true);
    setVerifyStep('sending');
    try {
      const { data } = await axios.post(`${API}/telegram/accounts/${verifyAccountId}/send-code`, {}, { headers });
      handleVerifyResponse(data);
    } catch (e) {
      setVerifyStep('error');
      setVerifyMessage(e.response?.data?.detail || e.message);
    }
    setVerifyLoading(false);
  };

  const submitCode = async () => {
    if (!verifyCode.trim()) return;
    setVerifyLoading(true);
    setVerifyStep('verifying');
    try {
      const { data } = await axios.post(`${API}/telegram/accounts/${verifyAccountId}/verify-code`, { code: verifyCode.trim() }, { headers });
      handleVerifyResponse(data);
    } catch (e) {
      setVerifyStep('error');
      setVerifyMessage(e.response?.data?.detail || e.message);
    }
    setVerifyLoading(false);
  };

  const submit2FA = async () => {
    if (!verify2FA.trim()) return;
    setVerifyLoading(true);
    setVerifyStep('verifying_2fa');
    try {
      const { data } = await axios.post(`${API}/telegram/accounts/${verifyAccountId}/verify-2fa`, { password: verify2FA.trim() }, { headers });
      handleVerifyResponse(data);
    } catch (e) {
      setVerifyStep('error');
      setVerifyMessage(e.response?.data?.detail || e.message);
    }
    setVerifyLoading(false);
  };

  const handleVerifyResponse = (data) => {
    setVerifyMessage(data.message || '');
    if (data.status === 'connected') {
      setVerifyStep('connected');
      fetchAccounts();
    } else if (data.status === 'code_sent') {
      setVerifyStep('code_sent');
    } else if (data.status === '2fa_required') {
      setVerifyStep('2fa_required');
    } else if (data.status === 'error') {
      setVerifyStep('error');
    } else if (data.status === 'simulated') {
      setVerifyStep('connected');
      setVerifyMessage('Simulated mode - Telethon not available in this environment');
      fetchAccounts();
    }
  };

  const closeVerifyDialog = () => {
    setVerifyDialogOpen(false);
    setVerifyAccountId(null);
    setVerifyStep('idle');
    setVerifyCode('');
    setVerify2FA('');
    setVerifyMessage('');
  };

  return (
    <div className="space-y-4" data-testid="telegram-page">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight font-['Chivo']">Telegram Accounts</h2>
          <p className="text-xs text-[#52525B] mt-0.5">{accounts.length} hesap kayitli</p>
        </div>
        <Button
          onClick={() => setShowAdd(true)}
          className="bg-white text-black hover:bg-gray-200 rounded-sm text-xs"
          data-testid="add-account-btn"
        >
          <Plus className="w-3.5 h-3.5 mr-1.5" /> Hesap Ekle
        </Button>
      </div>

      {accounts.length === 0 ? (
        <div className="bg-[#121214] border border-white/[0.08] rounded-sm p-12 text-center">
          <Phone className="w-8 h-8 text-[#52525B] mx-auto mb-3" />
          <p className="text-sm text-[#8B8B96]">Henuz Telegram hesabi eklenmedi</p>
          <p className="text-xs text-[#52525B] mt-1">AI ajanlarini baslatmak icin Telegram hesaplarinizi ekleyin</p>
        </div>
      ) : (
        <div className="space-y-1">
          {accounts.map((acc, i) => (
            <div key={acc._id} className="bg-[#121214] border border-white/[0.08] rounded-sm flex items-center gap-4 px-4 py-3" data-testid={`telegram-account-${i}`}>
              <div className={`w-2 h-2 rounded-full ${acc.is_connected ? 'bg-[#00E676]' : 'bg-[#52525B]'}`} />

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold font-mono">{acc.phone_number}</span>
                  {acc.display_name && <span className="text-xs text-[#8B8B96]">({acc.display_name})</span>}
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <Badge className="text-[9px] rounded-none border px-1.5 py-0 h-4 bg-transparent"
                    style={{
                      color: acc.is_connected ? '#00E676' : acc.session_string ? '#FFD700' : '#52525B',
                      borderColor: acc.is_connected ? '#00E67640' : acc.session_string ? '#FFD70040' : '#52525B40'
                    }}
                  >
                    {acc.is_connected ? 'Bagli' : acc.session_string ? 'Session Var' : 'Dogrulanmadi'}
                  </Badge>
                  {acc.assigned_agent_name ? (
                    <Badge className="text-[9px] rounded-none border px-1.5 py-0 h-4 bg-transparent text-[#00E676] border-[#00E67640] gap-1">
                      <Users className="w-2.5 h-2.5" />
                      {acc.assigned_agent_name}
                    </Badge>
                  ) : (
                    <Badge className="text-[9px] rounded-none border px-1.5 py-0 h-4 bg-transparent text-[#52525B] border-[#52525B40]">
                      Agent atanmadi
                    </Badge>
                  )}
                  <span className="text-[10px] font-mono text-[#52525B]">
                    api_id: {acc.api_id?.slice(0, 6)}...
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => startConnect(acc)}
                  className={`${acc.is_connected ? 'text-[#8B8B96]' : 'text-[#00E676]'} hover:bg-white/5 h-7 px-2 text-xs gap-1.5`}
                  data-testid={`connect-account-${i}`}
                >
                  {acc.is_connected ? (
                    <><CheckCircle className="w-3.5 h-3.5" /> Bagli</>
                  ) : (
                    <><Wifi className="w-3.5 h-3.5" /> Baglan</>
                  )}
                </Button>
                <Switch
                  checked={acc.is_active}
                  onCheckedChange={() => toggleAccount(acc._id)}
                  data-testid={`toggle-account-${i}`}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => deleteAccount(acc._id)}
                  className="text-[#FF2A2A]/50 hover:text-[#FF2A2A] hover:bg-[#FF2A2A]/10 h-7 w-7 p-0"
                  data-testid={`delete-account-${i}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ═══ ADD ACCOUNT DIALOG ═══ */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="bg-[#121214] border-white/[0.08] text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="font-['Chivo'] tracking-tight">Telegram Hesabi Ekle</DialogTitle>
            <DialogDescription className="text-xs text-[#52525B]">
              Telegram API bilgilerinizi girin. my.telegram.org adresinden API ID ve Hash alabilirsiniz.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            <div>
              <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">Telefon Numarasi</label>
              <Input
                value={newAccount.phone_number}
                onChange={(e) => setNewAccount({ ...newAccount, phone_number: e.target.value })}
                placeholder="+905551234567"
                className="mt-1 bg-black/30 border-white/10 text-xs h-9 rounded-sm font-mono"
                data-testid="input-phone"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">API ID</label>
                <Input
                  value={newAccount.api_id}
                  onChange={(e) => setNewAccount({ ...newAccount, api_id: e.target.value })}
                  placeholder="12345678"
                  className="mt-1 bg-black/30 border-white/10 text-xs h-9 rounded-sm font-mono"
                  data-testid="input-api-id"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">API Hash</label>
                <Input
                  value={newAccount.api_hash}
                  onChange={(e) => setNewAccount({ ...newAccount, api_hash: e.target.value })}
                  placeholder="abc123def456..."
                  className="mt-1 bg-black/30 border-white/10 text-xs h-9 rounded-sm font-mono"
                  data-testid="input-api-hash"
                />
              </div>
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">Gorunen Ad (Opsiyonel)</label>
              <Input
                value={newAccount.display_name}
                onChange={(e) => setNewAccount({ ...newAccount, display_name: e.target.value })}
                placeholder="Ajan hesabi #1"
                className="mt-1 bg-black/30 border-white/10 text-xs h-9 rounded-sm"
                data-testid="input-display-name"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">
                Session String (Opsiyonel - varsa dogrudan baglanir)
              </label>
              <Input
                value={newAccount.session_string}
                onChange={(e) => setNewAccount({ ...newAccount, session_string: e.target.value })}
                placeholder="Telethon session string..."
                className="mt-1 bg-black/30 border-white/10 text-xs h-9 rounded-sm font-mono"
                data-testid="input-session-string"
              />
              <p className="text-[9px] text-[#52525B] mt-1">
                Session string varsa telefon dogrulamasi gerekmez. Yoksa hesabi ekledikten sonra "Baglan" butonuyla dogrulama yapabilirsiniz.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setShowAdd(false)} className="text-[#8B8B96] rounded-sm text-xs">Iptal</Button>
              <Button onClick={addAccount} className="bg-white text-black hover:bg-gray-200 rounded-sm text-xs" data-testid="save-account-btn">
                Hesap Ekle
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ═══ VERIFICATION FLOW DIALOG ═══ */}
      <Dialog open={verifyDialogOpen} onOpenChange={(open) => { if (!open) closeVerifyDialog(); }}>
        <DialogContent className="bg-[#121214] border-white/[0.08] text-white max-w-md">
          <DialogHeader>
            <DialogTitle className="font-['Chivo'] tracking-tight flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#00E676]" />
              Telegram Baglantisi
            </DialogTitle>
            <DialogDescription className="text-xs text-[#8B8B96]">
              {verifyPhone} numarasi icin dogrulama
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            {/* ── STEP INDICATOR ── */}
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider">
              <span className={verifyStep === 'idle' || verifyStep === 'sending' ? 'text-[#00E676]' : 'text-[#52525B]'}>1. Kod Gonder</span>
              <ArrowRight className="w-3 h-3 text-[#52525B]" />
              <span className={verifyStep === 'code_sent' || verifyStep === 'verifying' ? 'text-[#00E676]' : 'text-[#52525B]'}>2. Kod Gir</span>
              <ArrowRight className="w-3 h-3 text-[#52525B]" />
              <span className={verifyStep === 'connected' ? 'text-[#00E676]' : 'text-[#52525B]'}>3. Bagli</span>
            </div>

            {/* ── STATUS MESSAGE ── */}
            {verifyMessage && (
              <div className={`flex items-start gap-2 text-xs p-3 border rounded-sm ${
                verifyStep === 'error' ? 'text-[#FF2A2A] bg-[#FF2A2A]/5 border-[#FF2A2A]/20' :
                verifyStep === 'connected' ? 'text-[#00E676] bg-[#00E676]/5 border-[#00E676]/20' :
                'text-[#FFD700] bg-[#FFD700]/5 border-[#FFD700]/20'
              }`} data-testid="verify-message">
                {verifyStep === 'error' ? <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" /> :
                 verifyStep === 'connected' ? <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5" /> :
                 <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" />}
                <span>{verifyMessage}</span>
              </div>
            )}

            {/* ── IDLE: Send Code Button ── */}
            {(verifyStep === 'idle' || (verifyStep === 'error' && !verifyCode)) && (
              <div className="space-y-3">
                <p className="text-xs text-[#8B8B96]">
                  Telegram hesabiniza dogrulama kodu gonderilecek. Kodu aldiktan sonra buraya girmeniz yeterli.
                </p>
                <Button
                  onClick={sendCode}
                  disabled={verifyLoading}
                  className="w-full bg-white text-black hover:bg-gray-200 rounded-sm text-xs h-10"
                  data-testid="send-code-btn"
                >
                  {verifyLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Phone className="w-4 h-4 mr-2" />}
                  Dogrulama Kodu Gonder
                </Button>
              </div>
            )}

            {/* ── SENDING ── */}
            {verifyStep === 'sending' && (
              <div className="flex items-center justify-center gap-2 py-4">
                <Loader2 className="w-5 h-5 animate-spin text-[#00E676]" />
                <span className="text-xs text-[#8B8B96]">Baglaniyor...</span>
              </div>
            )}

            {/* ── CODE SENT: Enter Code ── */}
            {(verifyStep === 'code_sent' || (verifyStep === 'error' && verifyCode) || verifyStep === 'verifying') && (
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">Dogrulama Kodu</label>
                  <Input
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="12345"
                    className="mt-1 bg-black/30 border-white/10 text-lg h-12 rounded-sm font-mono text-center tracking-[0.5em]"
                    maxLength={6}
                    autoFocus
                    onKeyDown={(e) => e.key === 'Enter' && submitCode()}
                    data-testid="verify-code-input"
                  />
                  <p className="text-[9px] text-[#52525B] mt-1">Telegram uygulamaniza veya SMS olarak gelen kodu girin</p>
                </div>
                <Button
                  onClick={submitCode}
                  disabled={verifyLoading || !verifyCode.trim()}
                  className="w-full bg-white text-black hover:bg-gray-200 rounded-sm text-xs h-10"
                  data-testid="submit-code-btn"
                >
                  {verifyLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <KeyRound className="w-4 h-4 mr-2" />}
                  Kodu Dogrula
                </Button>
                <Button
                  variant="ghost"
                  onClick={sendCode}
                  disabled={verifyLoading}
                  className="w-full text-[#8B8B96] rounded-sm text-xs"
                >
                  Kodu tekrar gonder
                </Button>
              </div>
            )}

            {/* ── 2FA Required ── */}
            {(verifyStep === '2fa_required' || verifyStep === 'verifying_2fa') && (
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">2FA Sifresi</label>
                  <Input
                    type="password"
                    value={verify2FA}
                    onChange={(e) => setVerify2FA(e.target.value)}
                    placeholder="2FA sifreniz..."
                    className="mt-1 bg-black/30 border-white/10 text-sm h-10 rounded-sm"
                    autoFocus
                    onKeyDown={(e) => e.key === 'Enter' && submit2FA()}
                    data-testid="verify-2fa-input"
                  />
                  <p className="text-[9px] text-[#52525B] mt-1">Bu hesapta iki faktorlu dogrulama aktif</p>
                </div>
                <Button
                  onClick={submit2FA}
                  disabled={verifyLoading || !verify2FA.trim()}
                  className="w-full bg-white text-black hover:bg-gray-200 rounded-sm text-xs h-10"
                  data-testid="submit-2fa-btn"
                >
                  {verifyLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ShieldCheck className="w-4 h-4 mr-2" />}
                  2FA Dogrula
                </Button>
              </div>
            )}

            {/* ── CONNECTED ── */}
            {verifyStep === 'connected' && (
              <div className="text-center py-4 space-y-3">
                <CheckCircle className="w-10 h-10 text-[#00E676] mx-auto" />
                <p className="text-sm font-semibold text-[#00E676]">Basariyla Baglandi!</p>
                <p className="text-xs text-[#8B8B96]">Session kaydedildi. Bir sonraki baglanmada dogrulama gerekmeyecek.</p>
                <Button
                  onClick={closeVerifyDialog}
                  className="bg-white/10 border border-white/10 text-white hover:bg-white/15 rounded-sm text-xs"
                  data-testid="verify-done-btn"
                >
                  Tamam
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
