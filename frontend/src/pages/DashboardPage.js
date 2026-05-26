import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import LiveFeed from '../components/LiveFeed';
import axios from 'axios';
import {
  Users, MessageSquare, Radio, TrendingUp, TrendingDown,
  Play, Square, Zap, AlertTriangle
} from 'lucide-react';
import { Button } from '../components/ui/button';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

function StatCard({ label, value, icon: Icon, color = '#FFFFFF', sub }) {
  return (
    <div className="bg-[#121214] border border-white/[0.08] p-4 rounded-sm" data-testid={`stat-${label.toLowerCase().replace(/\s/g, '-')}`}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-[10px] uppercase tracking-[0.2em] font-medium text-[#8B8B96]">{label}</span>
        <Icon className="w-4 h-4" style={{ color }} />
      </div>
      <div className="font-mono text-2xl font-bold tracking-tight" style={{ color }}>{value}</div>
      {sub && <p className="text-[10px] text-[#52525B] mt-1 font-mono">{sub}</p>}
    </div>
  );
}

function SentimentBar({ sentiments }) {
  const total = Object.values(sentiments).reduce((a, b) => a + b, 0) || 1;
  const bullish = ((sentiments.bullish || 0) + (sentiments.euphoric || 0)) / total * 100;
  const bearish = ((sentiments.bearish || 0) + (sentiments.panic || 0)) / total * 100;
  const neutral = 100 - bullish - bearish;

  return (
    <div className="bg-[#121214] border border-white/[0.08] p-4 rounded-sm" data-testid="sentiment-bar">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[10px] uppercase tracking-[0.2em] font-medium text-[#8B8B96]">Market Sentiment</span>
      </div>
      <div className="flex h-4 rounded-none overflow-hidden border border-white/[0.08]">
        {bullish > 0 && <div className="bg-[#00E676]" style={{ width: `${bullish}%` }} />}
        {neutral > 0 && <div className="bg-[#52525B]" style={{ width: `${neutral}%` }} />}
        {bearish > 0 && <div className="bg-[#FF2A2A]" style={{ width: `${bearish}%` }} />}
      </div>
      <div className="flex justify-between mt-2 font-mono text-[10px]">
        <span className="text-[#00E676]">BULL {bullish.toFixed(0)}%</span>
        <span className="text-[#52525B]">NEUTRAL {neutral.toFixed(0)}%</span>
        <span className="text-[#FF2A2A]">BEAR {bearish.toFixed(0)}%</span>
      </div>
    </div>
  );
}

function AgentStatusList({ agents }) {
  return (
    <div className="bg-[#121214] border border-white/[0.08] rounded-sm h-full" data-testid="agent-status-list">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.08]">
        <span className="text-[10px] uppercase tracking-[0.2em] font-medium text-[#8B8B96]">Agent Status</span>
        <span className="text-[10px] font-mono text-[#52525B]">{agents.filter(a => a.is_active).length} active</span>
      </div>
      <div className="overflow-auto max-h-80 p-2 space-y-0.5">
        {agents.map((agent, i) => (
          <div key={agent._id || i} className="flex items-center gap-2 px-2 py-1.5 hover:bg-white/[0.03] rounded-sm" data-testid={`agent-status-${i}`}>
            <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${agent.is_active ? 'bg-[#00E676]' : 'bg-[#52525B]'}`} />
            <span className="text-xs font-medium flex-1 truncate">{agent.name}</span>
            <span className="text-[9px] font-mono text-[#52525B] uppercase">{agent.mood || 'idle'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { token } = useAuth();
  const [stats, setStats] = useState(null);
  const [messages, setMessages] = useState([]);
  const [agents, setAgents] = useState([]);
  const wsRef = useRef(null);

  const headers = { Authorization: `Bearer ${token}` };

  const fetchData = useCallback(async () => {
    try {
      const [statsRes, msgsRes, agentsRes] = await Promise.all([
        axios.get(`${API}/dashboard/stats`, { headers }),
        axios.get(`${API}/messages?limit=50`, { headers }),
        axios.get(`${API}/agents`, { headers }),
      ]);
      setStats(statsRes.data);
      setMessages(msgsRes.data);
      setAgents(agentsRes.data);
    } catch (e) {
      console.error('Dashboard fetch error:', e);
    }
  }, [token]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 15000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // WebSocket
  useEffect(() => {
    const wsUrl = process.env.REACT_APP_BACKEND_URL?.replace('https://', 'wss://').replace('http://', 'ws://');
    if (!wsUrl) return;

    const connect = () => {
      const ws = new WebSocket(`${wsUrl}/api/ws`);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'new_message') {
            setMessages(prev => [...prev.slice(-99), data.data]);
          }
        } catch {}
      };
      ws.onclose = () => setTimeout(connect, 5000);
      wsRef.current = ws;
    };
    connect();

    return () => wsRef.current?.close();
  }, []);

  const handleOrchestrator = async (action) => {
    try {
      await axios.post(`${API}/orchestrator/${action}`, {}, { headers });
      fetchData();
    } catch (e) {
      console.error(`Orchestrator ${action} error:`, e);
    }
  };

  const isRunning = stats?.orchestrator?.is_running;

  return (
    <div className="space-y-4" data-testid="dashboard-page">
      {/* Top Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <StatCard label="Active Agents" value={stats?.active_agents || 0} icon={Users} color="#00E676" sub={`/ ${stats?.total_agents || 0} total`} />
        <StatCard label="Total Messages" value={stats?.total_messages || 0} icon={MessageSquare} color="#FFFFFF" />
        <StatCard label="TG Accounts" value={stats?.total_accounts || 0} icon={Radio} color="#FFD700" sub={`${stats?.connected_accounts || 0} connected`} />
        <StatCard label="Orchestrator" value={isRunning ? 'RUNNING' : 'STOPPED'} icon={isRunning ? Zap : AlertTriangle} color={isRunning ? '#00E676' : '#FF2A2A'} />
        <StatCard label="Topic" value={stats?.orchestrator?.current_topic || 'None'} icon={TrendingUp} color="#8B8B96" />
        <StatCard label="Mood" value={stats?.orchestrator?.current_mood || 'neutral'} icon={TrendingDown} color="#FFD700" />
      </div>

      {/* Orchestrator Controls */}
      <div className="flex gap-2">
        <Button
          onClick={() => handleOrchestrator('start')}
          disabled={isRunning}
          className="bg-[#00E676]/10 text-[#00E676] border border-[#00E676]/20 hover:bg-[#00E676]/20 rounded-sm text-xs"
          data-testid="orchestrator-start-btn"
        >
          <Play className="w-3 h-3 mr-1.5" /> Start Engine
        </Button>
        <Button
          onClick={() => handleOrchestrator('stop')}
          disabled={!isRunning}
          className="bg-[#FF2A2A]/10 text-[#FF2A2A] border border-[#FF2A2A]/20 hover:bg-[#FF2A2A]/20 rounded-sm text-xs"
          data-testid="orchestrator-stop-btn"
        >
          <Square className="w-3 h-3 mr-1.5" /> Stop Engine
        </Button>
      </div>

      {/* Sentiment */}
      <SentimentBar sentiments={stats?.sentiments || {}} />

      {/* Main Grid: Feed + Agent Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4" style={{ minHeight: '420px' }}>
        <div className="lg:col-span-8 h-[420px]">
          <LiveFeed messages={messages} />
        </div>
        <div className="lg:col-span-4">
          <AgentStatusList agents={agents} />
        </div>
      </div>
    </div>
  );
}
