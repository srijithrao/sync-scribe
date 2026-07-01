import React, { useEffect, useRef } from 'react';
import { Terminal, Clock, User } from 'lucide-react';

export default function LiveTranscript({ transcripts }) {
  const bottomRef = useRef(null);

  // Automatically scroll to bottom when new transcripts arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  // Generate a deterministic color class for each speaker to make it visually clear
  const getSpeakerColor = (speaker) => {
    if (!speaker) return 'text-slate-400 border-slate-700 bg-slate-800';
    const sum = speaker.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const colors = [
      'text-teal-400 border-teal-500/20 bg-teal-500/10',
      'text-indigo-400 border-indigo-500/20 bg-indigo-500/10',
      'text-amber-400 border-amber-500/20 bg-amber-500/10',
      'text-pink-400 border-pink-500/20 bg-pink-500/10',
      'text-sky-400 border-sky-500/20 bg-sky-500/10',
      'text-emerald-400 border-emerald-500/20 bg-emerald-500/10',
    ];
    return colors[sum % colors.length];
  };

  return (
    <div className="flex flex-col h-[380px] rounded-2xl glass-panel border border-slate-800 overflow-hidden shadow-2xl">
      
      {/* Header bar */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-900/60 border-b border-slate-800/80">
        <div className="flex items-center space-x-2">
          <Terminal className="h-4 w-4 text-indigo-400" />
          <span className="text-sm font-semibold tracking-wide text-slate-200">Live Meeting Transcript</span>
        </div>
        <div className="flex items-center space-x-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-[10px] text-emerald-400 font-mono tracking-wider font-semibold">STREAMING STT</span>
        </div>
      </div>

      {/* Terminal Content scrolling area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar bg-slate-950/40">
        {transcripts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 text-slate-500 space-y-2">
            <div className="p-3 bg-slate-900/40 border border-slate-800/50 rounded-full animate-pulse">
              <Clock className="h-5 w-5 text-slate-600" />
            </div>
            <p className="text-xs">Waiting for voice input to transcribe...</p>
            <p className="text-[10px] text-slate-600 max-w-[200px]">Start speaking or trigger Try Demo Room to see transcription feeds.</p>
          </div>
        ) : (
          transcripts.map((item) => {
            const speakerColor = getSpeakerColor(item.speaker);
            return (
              <div 
                key={item.id || Math.random()} 
                className="group flex flex-col space-y-1 p-2.5 rounded-xl hover:bg-slate-900/35 border border-transparent hover:border-slate-900 transition-all duration-200"
              >
                <div className="flex items-center justify-between">
                  {/* Speaker name */}
                  <div className={`flex items-center space-x-1.5 px-2 py-0.5 rounded-full border text-[11px] font-semibold tracking-wide ${speakerColor}`}>
                    <User className="h-3 w-3" />
                    <span>{item.speaker || 'Unknown'}</span>
                  </div>
                  {/* Timestamp */}
                  <div className="flex items-center space-x-1 text-[10px] text-slate-500 font-mono">
                    <Clock className="h-3 w-3" />
                    <span>{item.timestamp}</span>
                  </div>
                </div>
                {/* Speech text */}
                <p className="text-sm text-slate-200 leading-relaxed font-sans pl-1.5 pt-0.5">
                  {item.text}
                </p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
      
    </div>
  );
}
