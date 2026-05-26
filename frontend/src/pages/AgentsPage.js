import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import axios from 'axios';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Switch } from '../components/ui/switch';
import { Badge } from '../components/ui/badge';
import { Slider } from '../components/ui/slider';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from '../components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from '../components/ui/select';
import { Users, Edit, Search, ChevronDown, ChevronUp, Phone, Link2, Unlink, Wifi } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const MOOD_COLORS = {
  euphoric: '#00E676', bullish: '#00E676', hyped: '#00E676',
  bearish: '#FF2A2A', panic: '#FF2A2A', anxious: '#FFD700',
  neutral: '#8B8B96', calm: '#8B8B96', zen: '#8B8B96',
  focused: '#FFFFFF', confident: '#FFD700', fomo: '#FFD700',
  reckless: '#FF2A2A', playful: '#00E676', philosophical: '#8B8B96',
  trolling: '#FFD700', swag: '#FFD700', investigative: '#FFFFFF',
  analytical: '#FFFFFF', alert: '#FFD700', cautious: '#8B8B96',
};

export default function AgentsPage() {
  const { token } = useAuth();
  const [agents, setAgents] = useState([]);
  const [tgAccounts, setTgAccounts] = useState([]);
  const [search, setSearch] = useState('');
  const [editAgent, setEditAgent] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const headers = { Authorization: `Bearer ${token}` };

  const fetchData = useCallback(async () => {
    try {
      const [agRes, tgRes] = await Promise.all([
        axios.get(`${API}/agents`, { headers }),
        axios.get(`${API}/telegram/accounts`, { headers }),
      ]);
      setAgents(agRes.data);
      setTgAccounts(tgRes.data);
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const toggleAgent = async (id) => {
    try {
      await axios.post(`${API}/agents/${id}/toggle`, {}, { headers });
      fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const saveAgent = async () => {
    if (!editAgent) return;
    try {
      const { telegram_phone, telegram_display_name, telegram_connected, ...updateData } = editAgent;
      await axios.put(`${API}/agents/${editAgent._id}`, updateData, { headers });
      setEditAgent(null);
      fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const assignTelegram = async (agentId, telegramAccountId) => {
    try {
      await axios.post(`${API}/agents/${agentId}/assign-telegram`, {
        telegram_account_id: telegramAccountId || null
      }, { headers });
      fetchData();
    } catch (e) {
      console.error(e);
    }
  };

  const filtered = agents.filter(a =>
    a.name?.toLowerCase().includes(search.toLowerCase()) ||
    a.character?.toLowerCase().includes(search.toLowerCase())
  );

  // Available TG accounts (not assigned to another agent, or assigned to the current agent)
  const getAvailableAccounts = (currentAgentId) => {
    return tgAccounts.filter(acc =>
      !acc.assigned_agent_name || acc.assigned_agent_id === currentAgentId
    );
  };

  return (
    <div className="space-y-4" data-testid="agents-page">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight font-['Chivo']">AI Agents</h2>
          <p className="text-xs text-[#52525B] mt-0.5">
            {agents.filter(a => a.is_active).length} / {agents.length} aktif
            {' '}&middot;{' '}
            {agents.filter(a => a.telegram_phone).length} TG bagli
          </p>
        </div>
        <div className="relative w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#52525B]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Agent ara..."
            className="pl-9 bg-[#121214] border-white/[0.08] text-sm h-9 rounded-sm"
            data-testid="agents-search"
          />
        </div>
      </div>

      {/* TG Account info bar */}
      {tgAccounts.length > 0 && (
        <div className="bg-[#121214] border border-white/[0.08] rounded-sm px-4 py-2 flex items-center gap-4" data-testid="tg-info-bar">
          <Phone className="w-3.5 h-3.5 text-[#8B8B96]" />
          <span className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">
            {tgAccounts.length} TG Hesap
          </span>
          <span className="text-[10px] font-mono text-[#52525B]">
            {tgAccounts.filter(a => a.assigned_agent_name).length} atanmis
          </span>
          <span className="text-[10px] font-mono text-[#52525B]">
            {tgAccounts.filter(a => !a.assigned_agent_name).length} bos
          </span>
        </div>
      )}

      <div className="space-y-1">
        {filtered.map((agent, i) => (
          <div key={agent._id} className="bg-[#121214] border border-white/[0.08] rounded-sm" data-testid={`agent-row-${i}`}>
            <div className="flex items-center gap-3 px-4 py-3">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${agent.is_active ? 'bg-[#00E676]' : 'bg-[#52525B]'}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold">{agent.name}</span>
                  <span className="text-[10px] font-mono text-[#52525B]">age:{agent.age}</span>
                  <Badge
                    className="text-[9px] rounded-none border px-1.5 py-0 h-4"
                    style={{
                      color: MOOD_COLORS[agent.mood] || '#8B8B96',
                      borderColor: (MOOD_COLORS[agent.mood] || '#8B8B96') + '40',
                      backgroundColor: 'transparent'
                    }}
                  >
                    {agent.mood}
                  </Badge>
                  {/* Telegram Account Badge */}
                  {agent.telegram_phone ? (
                    <Badge className="text-[9px] rounded-none border px-1.5 py-0 h-4 bg-transparent gap-1"
                      style={{
                        color: agent.telegram_connected ? '#00E676' : '#FFD700',
                        borderColor: agent.telegram_connected ? '#00E67640' : '#FFD70040'
                      }}
                    >
                      <Phone className="w-2.5 h-2.5" />
                      {agent.telegram_display_name || agent.telegram_phone}
                    </Badge>
                  ) : (
                    <Badge className="text-[9px] rounded-none border px-1.5 py-0 h-4 bg-transparent text-[#52525B] border-[#52525B40] gap-1">
                      <Unlink className="w-2.5 h-2.5" />
                      TG yok
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-[#8B8B96] truncate mt-0.5">{agent.character}</p>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-[#52525B]">
                  act:{(agent.activity_rate * 100).toFixed(0)}%
                </span>
                <Switch
                  checked={agent.is_active}
                  onCheckedChange={() => toggleAgent(agent._id)}
                  data-testid={`agent-toggle-${i}`}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEditAgent({ ...agent })}
                  className="text-[#8B8B96] hover:text-white h-7 w-7 p-0"
                  data-testid={`agent-edit-${i}`}
                >
                  <Edit className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setExpandedId(expandedId === agent._id ? null : agent._id)}
                  className="text-[#52525B] hover:text-white h-7 w-7 p-0"
                >
                  {expandedId === agent._id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </Button>
              </div>
            </div>

            {expandedId === agent._id && (
              <div className="px-4 pb-3 pt-1 border-t border-white/[0.05] space-y-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <span className="text-[9px] uppercase tracking-[0.2em] text-[#52525B]">Trading Style</span>
                    <p className="text-xs text-[#8B8B96] mt-0.5">{agent.trading_style}</p>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase tracking-[0.2em] text-[#52525B]">Market View</span>
                    <p className="text-xs text-[#8B8B96] mt-0.5">{agent.market_view}</p>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase tracking-[0.2em] text-[#52525B]">Emoji Habit</span>
                    <p className="text-xs text-[#8B8B96] mt-0.5">{agent.emoji_habit}</p>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase tracking-[0.2em] text-[#52525B]">Online Hours</span>
                    <p className="text-xs text-[#8B8B96] mt-0.5 font-mono">
                      {agent.online_hours?.slice(0, 5).join(', ')}{agent.online_hours?.length > 5 ? '...' : ''}
                    </p>
                  </div>
                </div>
                {/* Telegram Account Assignment */}
                <div className="bg-black/20 border border-white/[0.05] rounded-sm p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Link2 className="w-3.5 h-3.5 text-[#8B8B96]" />
                      <span className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">Telegram Hesabi Ata</span>
                    </div>
                    {agent.telegram_phone && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => assignTelegram(agent._id, null)}
                        className="text-[#FF2A2A]/60 hover:text-[#FF2A2A] text-[10px] h-6 px-2"
                        data-testid={`unassign-tg-${i}`}
                      >
                        <Unlink className="w-3 h-3 mr-1" /> Kaldir
                      </Button>
                    )}
                  </div>
                  <div className="mt-2">
                    <Select
                      value={agent.telegram_account_id || "none"}
                      onValueChange={(val) => assignTelegram(agent._id, val === "none" ? null : val)}
                    >
                      <SelectTrigger className="bg-black/30 border-white/10 text-xs h-8 rounded-sm" data-testid={`tg-select-${i}`}>
                        <SelectValue placeholder="TG hesabi sec..." />
                      </SelectTrigger>
                      <SelectContent className="bg-[#121214] border-white/10 text-white">
                        <SelectItem value="none" className="text-xs text-[#52525B]">-- Hesap secilmedi --</SelectItem>
                        {tgAccounts.map(acc => (
                          <SelectItem
                            key={acc._id}
                            value={acc._id}
                            className="text-xs"
                            disabled={!!(acc.assigned_agent_name && acc.assigned_agent_name !== agent.name)}
                          >
                            <span className="flex items-center gap-2">
                              <span className={`w-1.5 h-1.5 rounded-full ${acc.is_connected ? 'bg-[#00E676]' : 'bg-[#52525B]'}`} />
                              {acc.phone_number}
                              {acc.display_name && <span className="text-[#52525B]">({acc.display_name})</span>}
                              {acc.assigned_agent_name && acc.assigned_agent_name !== agent.name && (
                                <span className="text-[#FF2A2A]">({acc.assigned_agent_name})</span>
                              )}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editAgent} onOpenChange={(open) => !open && setEditAgent(null)}>
        <DialogContent className="bg-[#121214] border-white/[0.08] text-white max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-['Chivo'] tracking-tight">Agent Duzenle: {editAgent?.name}</DialogTitle>
            <DialogDescription className="text-xs text-[#52525B]">Agent kisilik ve davranis ayarlarini degistir</DialogDescription>
          </DialogHeader>
          {editAgent && (
            <div className="space-y-4 mt-2">
              {/* Telegram Assignment in Edit */}
              <div className="bg-black/20 border border-white/[0.05] rounded-sm p-3">
                <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96] flex items-center gap-1.5">
                  <Phone className="w-3 h-3" /> Telegram Hesabi
                </label>
                <Select
                  value={editAgent.telegram_account_id || "none"}
                  onValueChange={(val) => {
                    setEditAgent({ ...editAgent, telegram_account_id: val === "none" ? null : val });
                    assignTelegram(editAgent._id, val === "none" ? null : val);
                  }}
                >
                  <SelectTrigger className="mt-1 bg-black/30 border-white/10 text-xs h-8 rounded-sm" data-testid="edit-tg-select">
                    <SelectValue placeholder="TG hesabi sec..." />
                  </SelectTrigger>
                  <SelectContent className="bg-[#121214] border-white/10 text-white">
                    <SelectItem value="none" className="text-xs text-[#52525B]">-- Hesap yok --</SelectItem>
                    {tgAccounts.map(acc => (
                      <SelectItem key={acc._id} value={acc._id} className="text-xs">
                        {acc.phone_number} {acc.display_name ? `(${acc.display_name})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">Karakter</label>
                <textarea
                  value={editAgent.character || ''}
                  onChange={(e) => setEditAgent({ ...editAgent, character: e.target.value })}
                  className="w-full mt-1 bg-black/30 border border-white/10 rounded-sm p-2 text-xs text-white resize-none h-20 focus:ring-1 focus:ring-white"
                  data-testid="edit-character"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">System Prompt</label>
                <textarea
                  value={editAgent.system_prompt || ''}
                  onChange={(e) => setEditAgent({ ...editAgent, system_prompt: e.target.value })}
                  className="w-full mt-1 bg-black/30 border border-white/10 rounded-sm p-2 text-xs font-mono text-white resize-none h-32 focus:ring-1 focus:ring-white"
                  data-testid="edit-system-prompt"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">Ruh Hali</label>
                  <Input
                    value={editAgent.mood || ''}
                    onChange={(e) => setEditAgent({ ...editAgent, mood: e.target.value })}
                    className="mt-1 bg-black/30 border-white/10 text-xs h-8 rounded-sm"
                    data-testid="edit-mood"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">Market Gorusu</label>
                  <Input
                    value={editAgent.market_view || ''}
                    onChange={(e) => setEditAgent({ ...editAgent, market_view: e.target.value })}
                    className="mt-1 bg-black/30 border-white/10 text-xs h-8 rounded-sm"
                    data-testid="edit-market-view"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">
                  Aktivite Orani: {((editAgent.activity_rate || 0.5) * 100).toFixed(0)}%
                </label>
                <Slider
                  value={[editAgent.activity_rate * 100]}
                  onValueChange={([v]) => setEditAgent({ ...editAgent, activity_rate: v / 100 })}
                  max={100}
                  step={5}
                  className="mt-2"
                  data-testid="edit-activity-slider"
                />
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">
                  Agresiflik: {((editAgent.aggressiveness || 0.5) * 100).toFixed(0)}%
                </label>
                <Slider
                  value={[editAgent.aggressiveness * 100]}
                  onValueChange={([v]) => setEditAgent({ ...editAgent, aggressiveness: v / 100 })}
                  max={100}
                  step={5}
                  className="mt-2"
                  data-testid="edit-aggressiveness-slider"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="ghost"
                  onClick={() => setEditAgent(null)}
                  className="text-[#8B8B96] rounded-sm text-xs"
                >
                  Iptal
                </Button>
                <Button
                  onClick={saveAgent}
                  className="bg-white text-black hover:bg-gray-200 rounded-sm text-xs"
                  data-testid="agent-save-btn"
                >
                  Kaydet
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
