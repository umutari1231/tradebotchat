import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  LayoutDashboard, Users, Radio, Terminal, Settings, LogOut, Activity,
  ChevronLeft, ChevronRight
} from 'lucide-react';

const navItems = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/agents', label: 'Agents', icon: Users },
  { path: '/telegram', label: 'Telegram', icon: Radio },
  { path: '/commands', label: 'Commands', icon: Terminal },
  { path: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="min-h-screen flex bg-[#08080A]" data-testid="app-layout">
      {/* Sidebar */}
      <aside
        className={`${collapsed ? 'w-16' : 'w-56'} transition-all duration-150 border-r border-white/[0.08] flex flex-col h-screen sticky top-0`}
        data-testid="sidebar"
      >
        <div className="p-4 border-b border-white/[0.08] flex items-center gap-2">
          <div className="w-8 h-8 bg-[#00E676]/10 border border-[#00E676]/30 flex items-center justify-center rounded-sm flex-shrink-0">
            <Activity className="w-4 h-4 text-[#00E676]" />
          </div>
          {!collapsed && (
            <span className="text-sm font-bold tracking-tight font-['Chivo'] truncate">TRADE AI</span>
          )}
        </div>

        <nav className="flex-1 py-3 px-2 space-y-0.5">
          {navItems.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              data-testid={`nav-${label.toLowerCase()}`}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-sm text-sm transition-all duration-150 ${
                  isActive
                    ? 'bg-white/10 text-white border border-white/10'
                    : 'text-[#8B8B96] hover:text-white hover:bg-white/5'
                }`
              }
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="p-2 border-t border-white/[0.08] space-y-1">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center gap-3 px-3 py-2 rounded-sm text-sm text-[#52525B] hover:text-white hover:bg-white/5 w-full transition-all duration-150"
            data-testid="sidebar-toggle"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
          <button
            onClick={logout}
            className="flex items-center gap-3 px-3 py-2 rounded-sm text-sm text-[#FF2A2A]/60 hover:text-[#FF2A2A] hover:bg-[#FF2A2A]/5 w-full transition-all duration-150"
            data-testid="logout-btn"
          >
            <LogOut className="w-4 h-4" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-h-screen overflow-hidden">
        {/* Header */}
        <header className="h-12 border-b border-white/[0.08] flex items-center justify-between px-6 flex-shrink-0">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-[#00E676] pulse-dot" />
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#8B8B96] font-mono">System Online</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#52525B] font-mono">{user?.email}</span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
