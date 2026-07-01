import React, { useState, useEffect, useRef } from 'react';
import AudioStreamer from './components/AudioStreamer';
import LiveTranscript from './components/LiveTranscript';
import KanbanBoard from './components/KanbanBoard';
import { 
  Radio, 
  ArrowRight, 
  HelpCircle, 
  RotateCcw, 
  Play, 
  Square,
  LogOut, 
  Layers, 
  Cpu 
} from 'lucide-react';

const MOCK_DIALOG = [
  { speaker: "Sarah Jenkins", text: "Welcome team to the SyncScribe architecture review." },
  { speaker: "John Doe", text: "Glad to be here. I've been thinking about our backend connection manager design." },
  { speaker: "Alice Smith", text: "Yes, we need to ensure the WebSocket broadcasts are fully non-blocking." },
  { speaker: "Sarah Jenkins", text: "Agreed. Let's create a database schema proposal by tomorrow afternoon. Alice, can you own that?" },
  { speaker: "Alice Smith", text: "Sure! I will draft the postgres database schema and send it to the group channel." },
  { speaker: "John Doe", text: "Awesome. I will write the Uvicorn websocket routing in main.py by Friday." },
  { speaker: "Sarah Jenkins", text: "Perfect, and I'll build the React components for the frontend. Let's finalize this layout by next Monday." },
  { speaker: "Alice Smith", text: "Sounds like a solid plan. I'll get to work on the database schema right away." }
];

const MOCK_TASKS = {
  3: {
    id: "task_1",
    title: "Database Schema Proposal",
    description: "Draft postgres database schema and send to group channel.",
    assignee: "Alice Smith",
    deadline: "Tomorrow Afternoon",
    column: "todo"
  },
  5: {
    id: "task_2",
    title: "Websocket Routing main.py",
    description: "Write Uvicorn websocket routing in main.py for FastAPI backend.",
    assignee: "John Doe",
    deadline: "Friday",
    column: "todo"
  },
  6: {
    id: "task_3",
    title: "Build React Components",
    description: "Build React components for frontend dashboard layout.",
    assignee: "Sarah Jenkins",
    deadline: "Next Monday",
    column: "todo"
  }
};

export default function App() {
  const [roomId, setRoomId] = useState('');
  const [inMeeting, setInMeeting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [transcripts, setTranscripts] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [isDemoRunning, setIsDemoRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const socketRef = useRef(null);
  const localDemoIntervalRef = useRef(null);
  const localDemoIndexRef = useRef(0);

  // Connect to the FastAPI backend WebSocket
  const connectToRoom = (roomName, runDemoImmediately = false) => {
    setErrorMsg('');
    const targetRoom = roomName.trim() || 'demo-room';
    
    // Create WebSocket connection
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname.startsWith('192.168.');
    const wsProtocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    // Connect to deployed Render backend in prod, or localhost in dev
    const backendHost = isLocal ? `${window.location.hostname}:8000` : 'syncscribe-api.onrender.com';
    const wsUrl = `${wsProtocol}://${backendHost}/ws/meeting/${targetRoom}`;
    const ws = new WebSocket(wsUrl);
    socketRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      setInMeeting(true);
      setIsDemo(false);
      setTranscripts([]);
      setTasks([]);
      if (runDemoImmediately) {
        // Send a command to the backend to start the script demo loop
        ws.send(JSON.stringify({ type: 'START_DEMO' }));
        setIsDemoRunning(true);
      }
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        
        if (message.type === 'TRANSCRIPT_UPDATE') {
          setTranscripts((prev) => {
            // Avoid adding duplicate transcript IDs
            if (prev.some((t) => t.id === message.data.id)) return prev;
            return [...prev, message.data];
          });
        } 
        else if (message.type === 'KANBAN_UPDATE') {
          setTasks((prev) => {
            const exists = prev.some((t) => t.id === message.data.id);
            if (exists) {
              return prev.map((t) => (t.id === message.data.id ? message.data : t));
            }
            return [...prev, message.data];
          });
        } 
        else if (message.type === 'CARD_MOVED') {
          const { taskId, column } = message.data;
          setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, column } : t)));
        }
        else if (message.type === 'CLEAR_BOARD') {
          setTranscripts([]);
          setTasks([]);
        }
      } catch (err) {
        console.error("Error parsing websocket message:", err);
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      // If we disconnected while in meeting, fallback to demo mode or show error
      if (inMeeting && !isDemo) {
        setErrorMsg('Disconnected from server. Switched to offline demo fallback.');
        switchToLocalDemo();
      }
    };

    ws.onerror = (err) => {
      console.error("WebSocket error:", err);
      ws.close();
    };
  };

  // Offline local fallback simulation
  const switchToLocalDemo = () => {
    setIsDemo(true);
    setInMeeting(true);
    setIsConnected(false);
    setTranscripts([]);
    setTasks([]);
    localDemoIndexRef.current = 0;
  };

  const startLocalDemoLoop = () => {
    if (localDemoIntervalRef.current) clearInterval(localDemoIntervalRef.current);
    setIsDemoRunning(true);

    const runStep = () => {
      const idx = localDemoIndexRef.current;
      if (idx >= MOCK_DIALOG.length) {
        clearInterval(localDemoIntervalRef.current);
        setIsDemoRunning(false);
        return;
      }

      const sentence = MOCK_DIALOG[idx];
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

      // 1. Add transcript segment
      const newSegment = {
        id: `local_${idx}_${Date.now()}`,
        speaker: sentence.speaker,
        text: sentence.text,
        timestamp: timeStr
      };
      setTranscripts((prev) => [...prev, newSegment]);

      // 2. Process LLM task extraction asynchronously
      if (idx in MOCK_TASKS) {
        setTimeout(() => {
          const extractedTask = MOCK_TASKS[idx];
          setTasks((prev) => {
            const exists = prev.some((t) => t.id === extractedTask.id);
            if (exists) return prev;
            return [...prev, extractedTask];
          });
        }, 1200); // simulated processing delay
      }

      localDemoIndexRef.current = idx + 1;
    };

    // Run first step immediately
    runStep();
    
    // Set interval for subsequent lines
    localDemoIntervalRef.current = setInterval(runStep, 4000);
  };

  const stopLocalDemoLoop = () => {
    if (localDemoIntervalRef.current) {
      clearInterval(localDemoIntervalRef.current);
      localDemoIntervalRef.current = null;
    }
    setIsDemoRunning(false);
  };

  const handleStartDemo = () => {
    switchToLocalDemo();
    startLocalDemoLoop();
  };

  // Triggers streaming of raw PCM bytes
  const handleStartAudioStreaming = (binaryBuffer) => {
    if (binaryBuffer) {
      // If we have binary buffer and socket is open, stream it
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(binaryBuffer);
      }
    } else {
      setIsStreaming(true);
    }
  };

  const handleStopAudioStreaming = () => {
    setIsStreaming(false);
  };

  // Handles drag-and-drop card movement
  const handleCardMove = (taskId, targetColumn) => {
    // 1. Optimistic local update
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, column: targetColumn } : t)));

    // 2. Synchronize to server if connected
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN && !isDemo) {
      socketRef.current.send(
        JSON.stringify({
          type: 'CARD_MOVED',
          data: { taskId, column: targetColumn }
        })
      );
    }
  };

  const handleToggleDemoPlayback = () => {
    if (isDemo) {
      if (isDemoRunning) {
        stopLocalDemoLoop();
      } else {
        startLocalDemoLoop();
      }
    } else {
      // Server demo mode
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        if (isDemoRunning) {
          socketRef.current.send(JSON.stringify({ type: 'STOP_DEMO' }));
          setIsDemoRunning(false);
        } else {
          socketRef.current.send(JSON.stringify({ type: 'START_DEMO' }));
          setIsDemoRunning(true);
        }
      }
    }
  };

  const handleResetBoard = () => {
    setTranscripts([]);
    setTasks([]);
    localDemoIndexRef.current = 0;
    if (isDemo) {
      stopLocalDemoLoop();
    } else {
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: 'START_DEMO' }));
        setIsDemoRunning(true);
      }
    }
  };

  const handleLeaveMeeting = () => {
    if (socketRef.current) {
      socketRef.current.close();
    }
    if (localDemoIntervalRef.current) {
      clearInterval(localDemoIntervalRef.current);
    }
    setInMeeting(false);
    setIsStreaming(false);
    setIsDemoRunning(false);
    setTranscripts([]);
    setTasks([]);
    setErrorMsg('');
  };

  useEffect(() => {
    return () => {
      if (socketRef.current) socketRef.current.close();
      if (localDemoIntervalRef.current) clearInterval(localDemoIntervalRef.current);
    };
  }, []);

  // LANDING PAGE VIEW
  if (!inMeeting) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12 relative overflow-hidden bg-slate-950">
        
        {/* Glow circles background */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-[100px] pointer-events-none"></div>
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-emerald-500/5 rounded-full blur-[100px] pointer-events-none"></div>

        <div className="w-full max-w-md relative z-10">
          <div className="text-center mb-8 space-y-3">
            <div className="inline-flex items-center space-x-2 bg-indigo-950/60 border border-indigo-900/60 px-3 py-1 rounded-full text-xs font-semibold text-indigo-400">
              <Cpu className="h-3.5 w-3.5 animate-spin" />
              <span>Voice AI & Collaborative Planning</span>
            </div>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
              SyncScribe
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed max-w-xs mx-auto">
              Stream meeting audio, generate transcripts, and map action tasks to Kanban cards instantly.
            </p>
          </div>

          <div className="p-8 rounded-3xl glass-panel border border-slate-800/80 shadow-2xl space-y-6">
            <div className="space-y-2">
              <label htmlFor="room-input" className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Enter Room Name
              </label>
              <div className="relative">
                <input
                  id="room-input"
                  type="text"
                  placeholder="e.g., engineering-sync"
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && connectToRoom(roomId)}
                  className="w-full bg-slate-900/80 border border-slate-800 focus:border-indigo-500 rounded-2xl py-3 px-4 pl-11 text-sm text-white placeholder-slate-500 outline-none transition-all duration-300"
                />
                <Radio className="absolute left-4 top-3.5 h-4 w-4 text-slate-500" />
              </div>
            </div>

            <button
              onClick={() => connectToRoom(roomId)}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3.5 px-4 rounded-2xl flex items-center justify-center space-x-2 hover:scale-[1.01] transition-all duration-300 shadow-lg shadow-indigo-600/20"
            >
              <span>Connect Workspace</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="flex items-center justify-between pt-4 border-t border-slate-800/60 text-xs">
              <span className="text-slate-500">First time trying SyncScribe?</span>
              <button
                onClick={handleStartDemo}
                className="text-indigo-400 hover:text-indigo-300 font-semibold hover:underline flex items-center space-x-1"
              >
                <span>Try Demo Room</span>
                <span className="text-[9px] bg-indigo-950 px-1.5 py-0.5 rounded border border-indigo-900/50">ZERO-CONFIG</span>
              </button>
            </div>
          </div>
          
          <div className="text-center mt-6 text-[10px] text-slate-600">
            For real streaming audio, ensure Python server is running on <code className="bg-slate-900 px-1 py-0.5 rounded">localhost:8000</code>.
          </div>
        </div>
      </div>
    );
  }

  // MEETING DASHBOARD VIEW
  return (
    <div className="min-h-screen flex flex-col bg-slate-950">
      
      {/* Header Panel */}
      <header className="px-6 py-4 glass-panel border-b border-slate-900 flex flex-col sm:flex-row items-center justify-between gap-4">
        
        <div className="flex items-center space-x-3">
          <div className="h-9 w-9 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-600/30">
            <Layers className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">SyncScribe</h1>
            <p className="text-[10px] text-slate-400 font-medium">Real-Time Meeting Room</p>
          </div>
        </div>

        {/* Current status display badges */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          
          {/* Room Name Badge */}
          <div className="px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300">
            Room: <span className="text-indigo-400">{isDemo ? 'demo-room' : roomId || 'default'}</span>
          </div>

          {/* Connection Status Badge */}
          {isConnected ? (
            <span className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
              <span>Server Online</span>
            </span>
          ) : isDemo ? (
            <span className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse"></span>
              <span>Local Simulation</span>
            </span>
          ) : (
            <span className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
              <span>Disconnected</span>
            </span>
          )}

          {/* Voice streaming status indicator */}
          {isStreaming && (
            <span className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 text-xs font-semibold animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-ping"></span>
              <span>Mic Active</span>
            </span>
          )}

        </div>

        {/* Action Controls */}
        <button
          onClick={handleLeaveMeeting}
          className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs font-semibold text-slate-300 hover:text-white transition-all duration-300 hover:scale-[1.02]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Exit Room</span>
        </button>

      </header>

      {/* Main Work Area */}
      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* Left Side: Audio Capturing + Transcript Feed (5 cols) */}
        <section className="lg:col-span-5 flex flex-col space-y-6">
          
          {/* Audio Capturing and Streaming widget */}
          <AudioStreamer 
            isConnected={isConnected} 
            isStreaming={isStreaming} 
            startStreaming={handleStartAudioStreaming} 
            stopStreaming={handleStopAudioStreaming}
            isDemo={isDemo}
          />

          {/* Scrolling Transcript window */}
          <LiveTranscript transcripts={transcripts} />

          {/* Playback simulation widget */}
          <div className="p-4 rounded-2xl glass-panel border border-slate-800/80 flex items-center justify-between">
            <div>
              <h4 className="text-xs font-semibold text-slate-200">Simulation Controls</h4>
              <p className="text-[10px] text-slate-400 mt-0.5">Toggle mock discussion scripts to fill content.</p>
            </div>
            
            <div className="flex space-x-2">
              <button
                onClick={handleToggleDemoPlayback}
                className={`p-2 rounded-lg border text-xs font-medium flex items-center space-x-1 transition-all duration-300 ${
                  isDemoRunning 
                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/20 hover:bg-amber-500/20' 
                    : 'bg-indigo-600/10 text-indigo-400 border-indigo-500/20 hover:bg-indigo-600/20'
                }`}
              >
                {isDemoRunning ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    <span>Stop Playback</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 fill-current" />
                    <span>Auto-Play Script</span>
                  </>
                )}
              </button>

              <button
                onClick={handleResetBoard}
                className="p-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-200 text-xs transition-all duration-300"
                title="Reset simulation data"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Connection Error Message Notification */}
          {errorMsg && (
            <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-xs">
              {errorMsg}
            </div>
          )}

        </section>

        {/* Right Side: Action Tasks Kanban Board (7 cols) */}
        <section className="lg:col-span-7 flex flex-col h-[670px] lg:h-auto">
          <KanbanBoard tasks={tasks} onCardMove={handleCardMove} />
        </section>

      </main>

      {/* Footer bar */}
      <footer className="py-4 border-t border-slate-900 text-center text-[10px] text-slate-600 font-mono tracking-wider">
        SYNC-SCRIBE DASHBOARD APPS &copy; 2026 | REAL-TIME LLM MEETING ANALYSIS SYSTEM
      </footer>

    </div>
  );
}
