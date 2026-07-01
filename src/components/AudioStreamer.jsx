import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Volume2, ShieldAlert } from 'lucide-react';

export default function AudioStreamer({ 
  isConnected, 
  isStreaming, 
  startStreaming, 
  stopStreaming,
  isDemo
}) {
  const [micError, setMicError] = useState(null);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const audioContextRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const scriptProcessorRef = useRef(null);
  const sendIntervalRef = useRef(null);
  const accumulatedSamplesRef = useRef([]);

  // Resampling helper function (downsamples Float32 to target rate)
  const resample = (inputBuffer, fromSampleRate, toSampleRate) => {
    if (fromSampleRate === toSampleRate) return inputBuffer;
    const sampleRateRatio = fromSampleRate / toSampleRate;
    const newLength = Math.round(inputBuffer.length / sampleRateRatio);
    const result = new Float32Array(newLength);
    let offsetResult = 0;
    let offsetInput = 0;
    
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
      let accum = 0;
      let count = 0;
      for (let i = offsetInput; i < nextOffsetBuffer && i < inputBuffer.length; i++) {
        accum += inputBuffer[i];
        count++;
      }
      result[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetInput = nextOffsetBuffer;
    }
    return result;
  };

  // Convert Float32Array (-1.0 to 1.0) to Int16 PCM (binary format)
  const convertFloat32ToInt16 = (buffer) => {
    const l = buffer.length;
    const buf = new Int16Array(l);
    for (let i = 0; i < l; i++) {
      let s = Math.max(-1, Math.min(1, buffer[i]));
      buf[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return buf;
  };

  const handleToggleStreaming = async () => {
    if (isStreaming) {
      cleanupStreaming();
      stopStreaming();
    } else {
      setMicError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;

        // Initialize Audio Context (try requesting 16kHz directly)
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioContextClass({ sampleRate: 16000 });
        audioContextRef.current = audioCtx;

        const source = audioCtx.createMediaStreamSource(stream);
        
        // 4096 buffer size, 1 input channel, 1 output channel
        const processor = audioCtx.createScriptProcessor(4096, 1, 1);
        scriptProcessorRef.current = processor;

        source.connect(processor);
        processor.connect(audioCtx.destination);

        accumulatedSamplesRef.current = [];

        // Audio process listener
        processor.onaudioprocess = (e) => {
          const inputData = e.inputBuffer.getChannelData(0);
          
          // Calculate volume level (RMS)
          let sum = 0;
          for (let i = 0; i < inputData.length; i++) {
            sum += inputData[i] * inputData[i];
          }
          const rms = Math.sqrt(sum / inputData.length);
          // Scale to 0-100
          setVolumeLevel(Math.min(100, Math.round(rms * 350)));

          // Resample and convert to Int16 PCM
          const resampled = resample(inputData, audioCtx.sampleRate, 16000);
          const int16PCM = convertFloat32ToInt16(resampled);
          
          // Accumulate samples
          accumulatedSamplesRef.current.push(...int16PCM);
        };

        // Stream binary audio every 250ms
        sendIntervalRef.current = setInterval(() => {
          if (accumulatedSamplesRef.current.length > 0) {
            const samplesToSend = new Int16Array(accumulatedSamplesRef.current);
            accumulatedSamplesRef.current = []; // Reset accumulator
            
            // Invoke the parent's audio sending callback
            startStreaming(samplesToSend.buffer);
          }
        }, 250);

        // Tell parent streaming is active
        startStreaming();

      } catch (err) {
        console.error("Microphone access error:", err);
        setMicError("Microphone access denied or unsupported browser.");
      }
    }
  };

  const cleanupStreaming = () => {
    if (sendIntervalRef.current) {
      clearInterval(sendIntervalRef.current);
      sendIntervalRef.current = null;
    }
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    setVolumeLevel(0);
  };

  useEffect(() => {
    return () => {
      cleanupStreaming();
    };
  }, []);

  return (
    <div className="p-6 rounded-2xl glass-panel glass-panel-glow border border-slate-800 transition-all duration-300">
      <div className="flex flex-col items-center justify-center space-y-4">
        
        {/* Toggle Button */}
        <button
          onClick={handleToggleStreaming}
          disabled={!isConnected && !isDemo}
          className={`relative group flex items-center justify-center p-6 rounded-full transition-all duration-500 shadow-lg ${
            isStreaming
              ? 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20 scale-105'
              : !isConnected && !isDemo
              ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
              : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/30'
          }`}
        >
          {isStreaming ? (
            <Mic className="h-10 w-10 text-white animate-pulse" />
          ) : (
            <MicOff className={`h-10 w-10 ${!isConnected && !isDemo ? 'text-slate-600' : 'text-white'}`} />
          )}

          {/* Glowing ring if streaming */}
          {isStreaming && (
            <span className="absolute inset-0 rounded-full border border-emerald-400 animate-ping opacity-60"></span>
          )}
        </button>

        {/* Status text */}
        <div className="text-center">
          <h3 className="text-lg font-semibold tracking-wide">
            {isStreaming ? 'Microphone Streaming Active' : 'Microphone Inactive'}
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            {!isConnected && !isDemo
              ? 'Connect to a room to start audio stream'
              : isStreaming
              ? 'Streaming raw 16kHz mono audio every 250ms'
              : 'Click button to capture audio feed'}
          </p>
        </div>

        {/* Audio Meter Visualizer */}
        <div className="w-full max-w-xs bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex items-center space-x-3">
          <Volume2 className={`h-4 w-4 ${isStreaming ? 'text-emerald-400' : 'text-slate-500'}`} />
          <div className="flex-1 h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div 
              className={`h-full transition-all duration-100 ease-out rounded-full ${
                isStreaming ? 'bg-gradient-to-r from-emerald-500 to-green-400' : 'bg-slate-700'
              }`}
              style={{ width: `${isStreaming ? volumeLevel : 0}%` }}
            ></div>
          </div>
          <span className="text-[10px] font-mono text-slate-400 w-6 text-right">
            {isStreaming ? `${volumeLevel}%` : '0%'}
          </span>
        </div>

        {/* Error notification */}
        {micError && (
          <div className="flex items-center space-x-2 text-rose-400 bg-rose-950/40 border border-rose-900/50 p-3 rounded-xl text-xs w-full max-w-xs">
            <ShieldAlert className="h-4 w-4 flex-shrink-0" />
            <span>{micError}</span>
          </div>
        )}
        
      </div>
    </div>
  );
}
