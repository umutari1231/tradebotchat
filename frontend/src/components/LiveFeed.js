import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';

const SENTIMENT_COLORS = {
  bullish: '#00E676',
  bearish: '#FF2A2A',
  euphoric: '#00E676',
  panic: '#FF2A2A',
  fomo: '#FFD700',
  neutral: '#8B8B96',
};

export default function LiveFeed({ messages = [] }) {
  const scrollRef = useRef(null);
  const [autoScroll, setAutoScroll] = useState(true);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, autoScroll]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    setAutoScroll(scrollHeight - scrollTop - clientHeight < 50);
  };

  return (
    <div className="h-full flex flex-col bg-black border border-white/[0.08] rounded-sm" data-testid="live-feed">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-3.5 h-3.5 text-[#00E676]" />
          <span className="text-[10px] uppercase tracking-[0.2em] font-medium text-[#8B8B96]">Live Feed</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-[#00E676] pulse-dot" />
          <span className="text-[10px] font-mono text-[#52525B]">{messages.length} msg</span>
        </div>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-auto p-3 space-y-1 font-mono text-xs"
      >
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-[#52525B] text-xs">
            <span>Waiting for messages...</span>
          </div>
        ) : (
          messages.map((msg, i) => (
            <div key={msg.id || i} className="slide-in flex gap-2 py-1 hover:bg-white/[0.02] px-1 rounded-sm group" data-testid={`feed-message-${i}`}>
              <span className="text-[#52525B] flex-shrink-0 w-16">
                {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--:--'}
              </span>
              <span
                className="flex-shrink-0 font-semibold w-28 truncate"
                style={{ color: msg.is_from_agent ? '#00E676' : '#FFD700' }}
              >
                {msg.agent_name || msg.real_user_name || 'Unknown'}
              </span>
              <span className="text-[#CCCCCC] flex-1 break-all">{msg.message_text}</span>
              {msg.sentiment && msg.sentiment !== 'neutral' && (
                <span
                  className="flex-shrink-0 text-[9px] uppercase tracking-wider px-1.5 py-0.5 border rounded-none"
                  style={{
                    color: SENTIMENT_COLORS[msg.sentiment] || '#8B8B96',
                    borderColor: (SENTIMENT_COLORS[msg.sentiment] || '#8B8B96') + '40'
                  }}
                >
                  {msg.sentiment}
                </span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
