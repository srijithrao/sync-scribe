import React, { useState } from 'react';
import { Calendar, User, CheckCircle2, Circle, HelpCircle, Kanban } from 'lucide-react';

const COLUMNS = [
  { id: 'todo', title: 'To Do', color: 'border-t-indigo-500 text-indigo-400 bg-indigo-500/5' },
  { id: 'in_progress', title: 'In Progress', color: 'border-t-amber-500 text-amber-400 bg-amber-500/5' },
  { id: 'done', title: 'Done', color: 'border-t-emerald-500 text-emerald-400 bg-emerald-500/5' }
];

export default function KanbanBoard({ tasks, onCardMove }) {
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [activeDropColumn, setActiveDropColumn] = useState(null);

  const handleDragStart = (e, taskId) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, columnId) => {
    e.preventDefault();
    if (activeDropColumn !== columnId) {
      setActiveDropColumn(columnId);
    }
  };

  const handleDragLeave = () => {
    setActiveDropColumn(null);
  };

  const handleDrop = (e, targetColumnId) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    if (taskId) {
      onCardMove(taskId, targetColumnId);
    }
    setDraggedTaskId(null);
    setActiveDropColumn(null);
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setActiveDropColumn(null);
  };

  return (
    <div className="flex flex-col h-full rounded-2xl glass-panel border border-slate-800 overflow-hidden shadow-2xl p-4 space-y-4">
      
      {/* Board Header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
        <div className="flex items-center space-x-2">
          <Kanban className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-200">AI-Extracted Action Items</h2>
        </div>
        <span className="text-[10px] text-indigo-400 font-mono tracking-wider font-semibold bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-900/50">
          COLLABORATIVE KANBAN
        </span>
      </div>

      {/* Columns Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1 overflow-y-auto custom-scrollbar">
        {COLUMNS.map((col) => {
          const colTasks = tasks.filter((t) => t.column === col.id);
          const isOver = activeDropColumn === col.id;

          return (
            <div
              key={col.id}
              onDragOver={(e) => handleDragOver(e, col.id)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, col.id)}
              className={`flex flex-col rounded-xl border border-slate-800/80 min-h-[350px] transition-all duration-300 ${col.color} ${
                isOver ? 'border-dashed border-slate-500 scale-[1.01] shadow-indigo-500/5 bg-slate-900/40' : 'bg-slate-950/30'
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between p-3 border-b border-slate-800/60 bg-slate-950/20">
                <span className="text-xs font-bold tracking-wide uppercase">{col.title}</span>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400">
                  {colTasks.length}
                </span>
              </div>

              {/* Cards List */}
              <div className="flex-1 p-3.5 space-y-3 overflow-y-auto custom-scrollbar">
                {colTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center p-4 border border-dashed border-slate-900 rounded-lg text-slate-600">
                    <Circle className="h-6 w-6 stroke-[1.5] mb-1.5 opacity-60" />
                    <p className="text-[10px]">No cards</p>
                  </div>
                ) : (
                  colTasks.map((task) => (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, task.id)}
                      onDragEnd={handleDragEnd}
                      className={`group relative p-4 rounded-xl border bg-slate-900/85 hover:bg-slate-900 border-slate-800/80 hover:border-slate-700 transition-all duration-200 cursor-grab active:cursor-grabbing shadow-md hover:shadow-lg ${
                        draggedTaskId === task.id ? 'opacity-40 scale-95 border-dashed border-indigo-400' : ''
                      }`}
                    >
                      {/* Glow effect on hover */}
                      <span className="absolute inset-0 rounded-xl bg-gradient-to-tr from-indigo-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"></span>

                      {/* Task title */}
                      <h4 className="text-xs font-semibold text-slate-100 group-hover:text-white transition-colors duration-200">
                        {task.title}
                      </h4>

                      {/* Task description */}
                      <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                        {task.description}
                      </p>

                      {/* Card meta data info */}
                      <div className="mt-3.5 pt-3 border-t border-slate-800/60 flex items-center justify-between text-[10px] text-slate-400">
                        {/* Assignee */}
                        <div className="flex items-center space-x-1.5 bg-slate-950/60 px-2 py-0.5 rounded border border-slate-800">
                          <User className="h-3 w-3 text-slate-500" />
                          <span className="font-medium text-[10px] text-slate-300">{task.assignee}</span>
                        </div>

                        {/* Deadline */}
                        <div className="flex items-center space-x-1 text-slate-500">
                          <Calendar className="h-3 w-3" />
                          <span className="font-mono text-[9px]">{task.deadline}</span>
                        </div>
                      </div>

                      {/* Status indicator pulse for pending/recent updates */}
                      {col.id === 'todo' && (
                        <span className="absolute -top-1 -right-1 flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
