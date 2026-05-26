import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import axios from 'axios';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Settings as SettingsIcon, Save, Database, Radio, Key } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CONFIG_ITEMS = [
  { key: 'group_id', label: 'Telegram Group ID', desc: 'The Telegram group where agents will operate', icon: Radio },
  { key: 'message_interval_min', label: 'Min Message Interval (sec)', desc: 'Minimum seconds between agent messages', icon: Database },
  { key: 'message_interval_max', label: 'Max Message Interval (sec)', desc: 'Maximum seconds between agent messages', icon: Database },
  { key: 'max_messages_per_hour', label: 'Max Messages/Hour', desc: 'Rate limit for agent messages per hour', icon: Database },
];

export default function SettingsPage() {
  const { token } = useAuth();
  const [configs, setConfigs] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const headers = { Authorization: `Bearer ${token}` };

  const fetchConfig = useCallback(async () => {
    try {
      const { data } = await axios.get(`${API}/config`, { headers });
      const map = {};
      data.forEach(c => { map[c.key] = c.value; });
      setConfigs(map);
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  useEffect(() => { fetchConfig(); }, [fetchConfig]);

  const saveConfig = async (key, value) => {
    setSaving(true);
    try {
      await axios.post(`${API}/config`, { key, value }, { headers });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      console.error(e);
    }
    setSaving(false);
  };

  const saveAll = async () => {
    for (const [key, value] of Object.entries(configs)) {
      await saveConfig(key, value);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl" data-testid="settings-page">
      <div>
        <h2 className="text-xl font-bold tracking-tight font-['Chivo']">System Settings</h2>
        <p className="text-xs text-[#52525B] mt-0.5">Configure the AI trading community system</p>
      </div>

      <div className="space-y-3">
        {CONFIG_ITEMS.map(({ key, label, desc, icon: Icon }) => (
          <div key={key} className="bg-[#121214] border border-white/[0.08] rounded-sm p-4" data-testid={`config-${key}`}>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-white/5 border border-white/[0.08] flex items-center justify-center rounded-sm flex-shrink-0 mt-0.5">
                <Icon className="w-4 h-4 text-[#8B8B96]" />
              </div>
              <div className="flex-1">
                <label className="text-sm font-medium">{label}</label>
                <p className="text-[10px] text-[#52525B] mt-0.5">{desc}</p>
                <div className="flex gap-2 mt-2">
                  <Input
                    value={configs[key] || ''}
                    onChange={(e) => setConfigs({ ...configs, [key]: e.target.value })}
                    placeholder={`Enter ${label.toLowerCase()}`}
                    className="bg-black/30 border-white/10 text-xs h-8 rounded-sm font-mono flex-1"
                    data-testid={`config-input-${key}`}
                  />
                  <Button
                    onClick={() => saveConfig(key, configs[key] || '')}
                    disabled={saving}
                    className="bg-white/5 border border-white/10 text-white hover:bg-white/10 rounded-sm text-xs h-8 px-3"
                    data-testid={`config-save-${key}`}
                  >
                    <Save className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <Button
          onClick={saveAll}
          disabled={saving}
          className="bg-white text-black hover:bg-gray-200 rounded-sm text-xs"
          data-testid="save-all-btn"
        >
          <Save className="w-3.5 h-3.5 mr-1.5" />
          {saving ? 'Saving...' : 'Save All Settings'}
        </Button>
        {saved && <span className="text-xs text-[#00E676] font-mono">Saved!</span>}
      </div>

      {/* System Info */}
      <div className="bg-[#121214] border border-white/[0.08] rounded-sm p-4">
        <div className="flex items-center gap-2 mb-3">
          <Key className="w-4 h-4 text-[#52525B]" />
          <span className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96]">System Info</span>
        </div>
        <div className="grid grid-cols-2 gap-4 text-xs font-mono">
          <div>
            <span className="text-[#52525B]">Backend URL</span>
            <p className="text-[#8B8B96] mt-0.5 break-all">{process.env.REACT_APP_BACKEND_URL}</p>
          </div>
          <div>
            <span className="text-[#52525B]">LLM Provider</span>
            <p className="text-[#8B8B96] mt-0.5">OpenAI GPT-4o (Emergent Key)</p>
          </div>
          <div>
            <span className="text-[#52525B]">Database</span>
            <p className="text-[#8B8B96] mt-0.5">MongoDB</p>
          </div>
          <div>
            <span className="text-[#52525B]">Telegram Client</span>
            <p className="text-[#8B8B96] mt-0.5">Telethon (async)</p>
          </div>
        </div>
      </div>
    </div>
  );
}
