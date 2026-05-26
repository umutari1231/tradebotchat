import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import axios from 'axios';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Terminal, Send, Clock } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const QUICK_COMMANDS = [
  { cmd: '/discuss', label: 'Discuss', params: { topic: '' }, color: '#FFFFFF' },
  { cmd: '/debate', label: 'Debate', params: { topic: '' }, color: '#FFD700' },
  { cmd: '/bullish', label: 'Bullish', params: {}, color: '#00E676' },
  { cmd: '/bearish', label: 'Bearish', params: {}, color: '#FF2A2A' },
  { cmd: '/marketpanic', label: 'Panic', params: {}, color: '#FF2A2A' },
  { cmd: '/markethype', label: 'Hype', params: {}, color: '#00E676' },
  { cmd: '/forceconversation', label: 'Force Chat', params: {}, color: '#FFD700' },
  { cmd: '/settopic', label: 'Set Topic', params: { topic: '' }, color: '#8B8B96' },
  { cmd: '/setemotion', label: 'Set Emotion', params: { emotion: '' }, color: '#8B8B96' },
];

export default function CommandCenter() {
  const { token } = useAuth();
  const [commandInput, setCommandInput] = useState('');
  const [history, setHistory] = useState([]);
  const [cmdHistory, setCmdHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);
  const outputRef = useRef(null);

  const headers = { Authorization: `Bearer ${token}` };

  const fetchHistory = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/orchestrator/commands?limit=20`, { headers });
      setCmdHistory(data);
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [history]);

  const executeCommand = async (cmd, params = {}) => {
    setLoading(true);
    const ts = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    
    setHistory(prev => [...prev, { type: 'input', text: `${cmd} ${JSON.stringify(params)}`, ts }]);

    try {
      const { data } = await axios.post(`${API}/orchestrator/command`, { command: cmd, params }, { headers });
      setHistory(prev => [...prev, { type: 'output', text: data.message || JSON.stringify(data), ts, status: data.status }]);
      fetchHistory();
    } catch (e) {
      const errMsg = e.response?.data?.detail || e.message;
      setHistory(prev => [...prev, { type: 'error', text: String(errMsg), ts }]);
    }
    setLoading(false);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!commandInput.trim()) return;

    const parts = commandInput.trim().split(' ');
    const cmd = parts[0];
    const paramStr = parts.slice(1).join(' ');

    let params = {};
    if (cmd === '/discuss' || cmd === '/debate' || cmd === '/settopic') {
      params = { topic: paramStr || 'BTC analizi' };
    } else if (cmd === '/setemotion') {
      params = { emotion: paramStr || 'euphoric' };
    } else if (cmd === '/settrend') {
      params = { trend: paramStr || 'bullish' };
    }

    executeCommand(cmd, params);
    setCommandInput('');
  };

  const handleQuickCommand = (qc) => {
    if (qc.params.topic !== undefined && qc.params.topic === '') {
      const topic = prompt(`${qc.label} topic:`, 'BTC analizi');
      if (topic) executeCommand(qc.cmd, { topic });
    } else if (qc.params.emotion !== undefined && qc.params.emotion === '') {
      const emotion = prompt('Emotion:', 'euphoric');
      if (emotion) executeCommand(qc.cmd, { emotion });
    } else {
      executeCommand(qc.cmd, qc.params);
    }
  };

  return (
    <div className="space-y-4 h-full flex flex-col" data-testid="command-center">
      <div>
        <h2 className="text-xl font-bold tracking-tight font-['Chivo']">Command Center</h2>
        <p className="text-xs text-[#52525B] mt-0.5">Control agent behavior in real-time</p>
      </div>

      {/* Quick Commands */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_COMMANDS.map((qc, i) => (
          <Button
            key={qc.cmd}
            variant="ghost"
            size="sm"
            onClick={() => handleQuickCommand(qc)}
            className="text-xs border border-white/[0.08] rounded-sm h-7 px-2.5 hover:bg-white/5"
            style={{ color: qc.color, borderColor: qc.color + '30' }}
            data-testid={`quick-cmd-${i}`}
          >
            {qc.label}
          </Button>
        ))}
      </div>

      {/* Terminal Output */}
      <div className="flex-1 bg-black border border-white/[0.08] rounded-sm flex flex-col min-h-[300px]">
        <div className="flex items-center gap-2 px-4 py-2 border-b border-white/[0.08]">
          <Terminal className="w-3.5 h-3.5 text-[#00E676]" />
          <span className="text-[10px] uppercase tracking-[0.2em] font-medium text-[#8B8B96]">Terminal</span>
        </div>

        <div ref={outputRef} className="flex-1 overflow-auto p-3 font-mono text-xs space-y-1" data-testid="terminal-output">
          <div className="text-[#52525B]">{'>'} Trade Community AI Agent System v1.0</div>
          <div className="text-[#52525B]">{'>'} Type a command or use quick buttons above</div>
          <div className="text-[#52525B]">{'>'} Available: /discuss, /debate, /bullish, /bearish, /marketpanic, /markethype, /forceconversation, /settopic, /setemotion</div>
          <div className="text-[#52525B] mb-2">---</div>
          
          {history.map((entry, i) => (
            <div key={i} className="slide-in">
              {entry.type === 'input' && (
                <div className="flex gap-2">
                  <span className="text-[#52525B]">[{entry.ts}]</span>
                  <span className="text-[#00E676]">{'>'}</span>
                  <span className="text-white">{entry.text}</span>
                </div>
              )}
              {entry.type === 'output' && (
                <div className="flex gap-2">
                  <span className="text-[#52525B]">[{entry.ts}]</span>
                  <span className={entry.status === 'ok' ? 'text-[#00E676]' : 'text-[#FFD700]'}>{entry.text}</span>
                </div>
              )}
              {entry.type === 'error' && (
                <div className="flex gap-2">
                  <span className="text-[#52525B]">[{entry.ts}]</span>
                  <span className="text-[#FF2A2A]">ERROR: {entry.text}</span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Input */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2 px-3 py-2 border-t border-white/[0.08]">
          <span className="text-[#00E676] font-mono text-sm">{'>'}</span>
          <Input
            ref={inputRef}
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="/discuss BTC analizi"
            className="flex-1 bg-transparent border-none text-xs font-mono text-white placeholder:text-[#52525B] h-7 focus-visible:ring-0 focus-visible:ring-offset-0 px-0"
            disabled={loading}
            data-testid="command-input"
          />
          <Button
            type="submit"
            disabled={loading}
            variant="ghost"
            size="sm"
            className="text-[#00E676] hover:text-[#00E676] h-7 w-7 p-0"
            data-testid="command-submit"
          >
            <Send className="w-3.5 h-3.5" />
          </Button>
        </form>
      </div>

      {/* Command History */}
      {cmdHistory.length > 0 && (
        <div className="bg-[#121214] border border-white/[0.08] rounded-sm">
          <div className="flex items-center gap-2 px-4 py-2 border-b border-white/[0.08]">
            <Clock className="w-3.5 h-3.5 text-[#52525B]" />
            <span className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">Recent Commands</span>
          </div>
          <div className="p-2 space-y-0.5 max-h-40 overflow-auto">
            {cmdHistory.slice(0, 10).map((cmd, i) => (
              <div key={cmd._id || i} className="flex items-center gap-2 px-2 py-1 text-xs font-mono" data-testid={`cmd-history-${i}`}>
                <span className="text-[#52525B] w-16 flex-shrink-0">
                  {cmd.timestamp ? new Date(cmd.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                </span>
                <span className="text-[#00E676]">{cmd.command}</span>
                <span className="text-[#8B8B96] truncate">{JSON.stringify(cmd.params || {})}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
