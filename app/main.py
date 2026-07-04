import asyncio
import datetime
import logging
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from app.managers.connection import ConnectionManager

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("syncscribe.main")

app = FastAPI(title="SyncScribe Server")

# Allow CORS for dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    
import asyncio
import datetime
import logging
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from app.managers.connection import ConnectionManager

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("syncscribe.main")

app = FastAPI(title="SyncScribe Server")

# Allow CORS for dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

manager = ConnectionManager()

# Predefined meeting dialog script for simulation
MEETING_DIALOG = [
    {"speaker": "Sarah Jenkins", "text": "Welcome team to the SyncScribe architecture review."},
    {"speaker": "John Doe", "text": "Glad to be here. I've been thinking about our backend connection manager design."},
    {"speaker": "Alice Smith", "text": "Yes, we need to ensure the WebSocket broadcasts are fully non-blocking."},
    {"speaker": "Sarah Jenkins", "text": "Agreed. Let's create a database schema proposal by tomorrow afternoon. Alice, can you own that?"},
    {"speaker": "Alice Smith", "text": "Sure! I will draft the postgres database schema and send it to the group channel."},
    {"speaker": "John Doe", "text": "Awesome. I will write the Uvicorn websocket routing in main.py by Friday."},
    {"speaker": "Sarah Jenkins", "text": "Perfect, and I'll build the React components for the frontend. Let's finalize this layout by next Monday."},
    {"speaker": "Alice Smith", "text": "Sounds like a solid plan. I'll get to work on the database schema right away."},
]

# Predefined tasks associated with specific sentences
TASK_EXTRACTIONS = {
    3: { # Triggered after sentence index 3 ("Agreed. Let's create a database schema proposal...")
        "id": "task_1",
        "title": "Database Schema Proposal",
        "description": "Draft postgres database schema and send to group channel.",
        "assignee": "Alice Smith",
        "deadline": "Tomorrow Afternoon",
        "column": "todo"
    },
    5: { # Triggered after sentence index 5 ("Awesome. I will write the Uvicorn websocket routing...")
        "id": "task_2",
        "title": "Websocket Routing main.py",
        "description": "Write Uvicorn websocket routing in main.py for FastAPI backend.",
        "assignee": "John Doe",
        "deadline": "Friday",
        "column": "todo"
    },
    6: { # Triggered after sentence index 6 ("Perfect, and I'll build the React components...")
        "id": "task_3",
        "title": "Build React Components",
        "description": "Build React components for frontend dashboard layout.",
        "assignee": "Sarah Jenkins",
        "deadline": "Next Monday",
        "column": "todo"
    }
}

# State managers per room
# room_id -> int (current line in script)
room_script_indices: dict[str, int] = {}
# room_id -> int (accumulated bytes from mic streaming)
room_audio_bytes: dict[str, int] = {}
# room_id -> list[dict] (history of tasks)
room_tasks: dict[str, list[dict]] = {}

# 16kHz mono 16-bit PCM = 32000 bytes per second.
# Let's trigger a new transcript sentence every 64,000 bytes (2 seconds of audio streaming).
BYTES_PER_SENTENCE_THRESHOLD = 64000

async def process_next_sentence(room_id: str):
    """Progresses the transcript script for a room and schedules LLM parsing."""
    if room_id not in room_script_indices:
        room_script_indices[room_id] = 0

    idx = room_script_indices[room_id]
    if idx >= len(MEETING_DIALOG):
        # Loop script for continuous demo/streaming
        idx = 0
        room_script_indices[room_id] = 0

    sentence = MEETING_DIALOG[idx]
    now_str = datetime.datetime.now().strftime("%H:%M:%S")
    
    transcript_event = {
        "type": "TRANSCRIPT_UPDATE",
        "data": {
            "id": f"s_{room_id}_{idx}_{datetime.datetime.now().timestamp()}",
            "speaker": sentence["speaker"],
            "text": sentence["text"],
            "timestamp": now_str
        }
    }
    
    # Broadcast transcript update immediately
    await manager.broadcast_to_room(room_id, transcript_event)
    logger.info(f"Broadcasted transcript line {idx} to room {room_id}")

    # Schedule simulated LLM parsing task asynchronously (non-blocking)
    asyncio.create_task(run_simulated_llm(room_id, idx))

    # Advance script counter
    room_script_indices[room_id] = idx + 1

async def run_simulated_llm(room_id: str, sentence_index: int):
    """Simulates an LLM evaluating the transcript to extract tasks (delay of 1.2 seconds)."""
    # Sleep to simulate parsing duration
    await asyncio.sleep(1.2)
    
    # Check if this sentence yields a task
    if sentence_index in TASK_EXTRACTIONS:
        task_data = TASK_EXTRACTIONS[sentence_index]
        
        # Save to local room task state
        if room_id not in room_tasks:
            room_tasks[room_id] = []
        
        # Avoid duplicate task ids in state
        room_tasks[room_id] = [t for t in room_tasks[room_id] if t["id"] != task_data["id"]]
        room_tasks[room_id].append(task_data)
        
        # Broadcast Kanban update
        kanban_event = {
            "type": "KANBAN_UPDATE",
            "data": task_data
        }
        await manager.broadcast_to_room(room_id, kanban_event)
        logger.info(f"LLM task extracted and broadcasted: {task_data['title']} in room {room_id}")

async def run_auto_demo_loop(room_id: str):
    """Continuously advances the meeting simulation for active demo users every 4 seconds."""
    logger.info(f"Starting auto demo loop for room: {room_id}")
    try:
        # Reset room index when starting demo
        room_script_indices[room_id] = 0
        if room_id in room_tasks:
            room_tasks[room_id].clear()
            
        # Send a reset Kanban board command to clear any stale cards
        await manager.broadcast_to_room(room_id, {"type": "CLEAR_BOARD"})
        
        for i in range(len(MEETING_DIALOG)):
            if room_id not in manager.active_connections or not manager.active_connections[room_id]:
                logger.info(f"No clients remaining. Stopping demo loop for room: {room_id}")
                break
            await process_next_sentence(room_id)
            await asyncio.sleep(4.0)
    except asyncio.CancelledError:
        logger.info(f"Auto demo loop cancelled for room: {room_id}")
    except Exception as e:
        logger.error(f"Error in auto demo loop for room {room_id}: {e}")

@app.get("/")
def read_root():
    return {"status": "running", "app": "SyncScribe Real-time Dashboard"}

@app.websocket("/ws/meeting/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str):
    await manager.connect(websocket, room_id)
    
    # If room tasks already exist, send them to the new joiner immediately to sync state
    if room_id in room_tasks:
        for task in room_tasks[room_id]:
            await websocket.send_json({
                "type": "KANBAN_UPDATE",
                "data": task
            })
            
    demo_task = None
    try:
        while True:
            # Wait for any incoming message (binary audio or structural text)
            message = await websocket.receive()
            
            if "bytes" in message:
                # Raw binary audio array buffer chunk (e.g. 250ms of audio)
                audio_data = message["bytes"]
                
                # Accumulate bytes in state
                if room_id not in room_audio_bytes:
                    room_audio_bytes[room_id] = 0
                room_audio_bytes[room_id] += len(audio_data)
                
                # Broadcast raw audio in room if we want voice indicators to pulse for other participants
                await manager.broadcast_to_room(
                    room_id, 
                    {"type": "AUDIO_STREAM_ACTIVE", "data": {"length": len(audio_data)}},
                    exclude=websocket
                )
                
                # If accumulated enough audio, trigger transcription line
                if room_audio_bytes[room_id] >= BYTES_PER_SENTENCE_THRESHOLD:
                    room_audio_bytes[room_id] = 0
                    await process_next_sentence(room_id)
                    
            elif "text" in message:
                # Structural JSON commands
                data = json.loads(message["text"])
                msg_type = data.get("type")
                payload = data.get("data", {})
                
                if msg_type == "START_DEMO":
                    # Cancel existing demo loop if running
                    if demo_task and not demo_task.done():
                        demo_task.cancel()
                    # Run auto-playing dialogue loop
                    demo_task = asyncio.create_task(run_auto_demo_loop(room_id))
                    
                elif msg_type == "STOP_DEMO":
                    if demo_task and not demo_task.done():
                        demo_task.cancel()
                        
                elif msg_type == "PING":
                    # Respond to heartbeat to maintain connection
                    await websocket.send_json({"type": "PONG"})
                        
                elif msg_type == "CARD_MOVED":
                    # Synchronize card movement across all clients in the room
                    task_id = payload.get("taskId")
                    new_column = payload.get("column")
                    
                    # Update local state
                    if room_id in room_tasks:
                        for t in room_tasks[room_id]:
                            if t["id"] == task_id:
                                t["column"] = new_column
                                break
                                
                    # Broadcast card movement to the rest of the room
                    await manager.broadcast_to_room(
                        room_id,
                        {"type": "CARD_MOVED", "data": {"taskId": task_id, "column": new_column}},
                        exclude=websocket
                    )
                    logger.info(f"Task {task_id} moved to {new_column} in room {room_id}")

    except WebSocketDisconnect:
        await manager.disconnect(websocket, room_id)
        if demo_task and not demo_task.done():
            demo_task.cancel()
    except Exception as e:
        logger.error(f"WebSocket error in room {room_id}: {e}")
        await manager.disconnect(websocket, room_id)
        if demo_task and not demo_task.done():
            demo_task.cancel()

    allow_headers=["*"],
)

manager = ConnectionManager()

# Predefined meeting dialog script for simulation
MEETING_DIALOG = [
    {"speaker": "Sarah Jenkins", "text": "Welcome team to the SyncScribe architecture review."},
    {"speaker": "John Doe", "text": "Glad to be here. I've been thinking about our backend connection manager design."},
    {"speaker": "Alice Smith", "text": "Yes, we need to ensure the WebSocket broadcasts are fully non-blocking."},
    {"speaker": "Sarah Jenkins", "text": "Agreed. Let's create a database schema proposal by tomorrow afternoon. Alice, can you own that?"},
    {"speaker": "Alice Smith", "text": "Sure! I will draft the postgres database schema and send it to the group channel."},
    {"speaker": "John Doe", "text": "Awesome. I will write the Uvicorn websocket routing in main.py by Friday."},
    {"speaker": "Sarah Jenkins", "text": "Perfect, and I'll build the React components for the frontend. Let's finalize this layout by next Monday."},
    {"speaker": "Alice Smith", "text": "Sounds like a solid plan. I'll get to work on the database schema right away."},
]

# Predefined tasks associated with specific sentences
TASK_EXTRACTIONS = {
    3: { # Triggered after sentence index 3 ("Agreed. Let's create a database schema proposal...")
        "id": "task_1",
        "title": "Database Schema Proposal",
        "description": "Draft postgres database schema and send to group channel.",
        "assignee": "Alice Smith",
        "deadline": "Tomorrow Afternoon",
        "column": "todo"
    },
    5: { # Triggered after sentence index 5 ("Awesome. I will write the Uvicorn websocket routing...")
        "id": "task_2",
        "title": "Websocket Routing main.py",
        "description": "Write Uvicorn websocket routing in main.py for FastAPI backend.",
        "assignee": "John Doe",
        "deadline": "Friday",
        "column": "todo"
    },
    6: { # Triggered after sentence index 6 ("Perfect, and I'll build the React components...")
        "id": "task_3",
        "title": "Build React Components",
        "description": "Build React components for frontend dashboard layout.",
        "assignee": "Sarah Jenkins",
        "deadline": "Next Monday",
        "column": "todo"
    }
}

# State managers per room
# room_id -> int (current line in script)
room_script_indices: dict[str, int] = {}
# room_id -> int (accumulated bytes from mic streaming)
room_audio_bytes: dict[str, int] = {}
# room_id -> list[dict] (history of tasks)
room_tasks: dict[str, list[dict]] = {}

# 16kHz mono 16-bit PCM = 32000 bytes per second.
# Let's trigger a new transcript sentence every 64,000 bytes (2 seconds of audio streaming).
BYTES_PER_SENTENCE_THRESHOLD = 64000

async def process_next_sentence(room_id: str):
    """Progresses the transcript script for a room and schedules LLM parsing."""
    if room_id not in room_script_indices:
        room_script_indices[room_id] = 0

    idx = room_script_indices[room_id]
    if idx >= len(MEETING_DIALOG):
        # Loop script for continuous demo/streaming
        idx = 0
        room_script_indices[room_id] = 0

    sentence = MEETING_DIALOG[idx]
    now_str = datetime.datetime.now().strftime("%H:%M:%S")
    
    transcript_event = {
        "type": "TRANSCRIPT_UPDATE",
        "data": {
            "id": f"s_{room_id}_{idx}_{datetime.datetime.now().timestamp()}",
            "speaker": sentence["speaker"],
            "text": sentence["text"],
            "timestamp": now_str
        }
    }
    
    # Broadcast transcript update immediately
    await manager.broadcast_to_room(room_id, transcript_event)
    logger.info(f"Broadcasted transcript line {idx} to room {room_id}")

    # Schedule simulated LLM parsing task asynchronously (non-blocking)
    asyncio.create_task(run_simulated_llm(room_id, idx))

    # Advance script counter
    room_script_indices[room_id] = idx + 1

async def run_simulated_llm(room_id: str, sentence_index: int):
    """Simulates an LLM evaluating the transcript to extract tasks (delay of 1.2 seconds)."""
    # Sleep to simulate parsing duration
    await asyncio.sleep(1.2)
    
    # Check if this sentence yields a task
    if sentence_index in TASK_EXTRACTIONS:
        task_data = TASK_EXTRACTIONS[sentence_index]
        
        # Save to local room task state
        if room_id not in room_tasks:
            room_tasks[room_id] = []
        
        # Avoid duplicate task ids in state
        room_tasks[room_id] = [t for t in room_tasks[room_id] if t["id"] != task_data["id"]]
        room_tasks[room_id].append(task_data)
        
        # Broadcast Kanban update
        kanban_event = {
            "type": "KANBAN_UPDATE",
            "data": task_data
        }
        await manager.broadcast_to_room(room_id, kanban_event)
        logger.info(f"LLM task extracted and broadcasted: {task_data['title']} in room {room_id}")

async def run_auto_demo_loop(room_id: str):
    """Continuously advances the meeting simulation for active demo users every 4 seconds."""
    logger.info(f"Starting auto demo loop for room: {room_id}")
    try:
        # Reset room index when starting demo
        room_script_indices[room_id] = 0
        if room_id in room_tasks:
            room_tasks[room_id].clear()
            
        # Send a reset Kanban board command to clear any stale cards
        await manager.broadcast_to_room(room_id, {"type": "CLEAR_BOARD"})
        
        for i in range(len(MEETING_DIALOG)):
            if room_id not in manager.active_connections or not manager.active_connections[room_id]:
                logger.info(f"No clients remaining. Stopping demo loop for room: {room_id}")
                break
            await process_next_sentence(room_id)
            await asyncio.sleep(4.0)
    except asyncio.CancelledError:
        logger.info(f"Auto demo loop cancelled for room: {room_id}")
    except Exception as e:
        logger.error(f"Error in auto demo loop for room {room_id}: {e}")

@app.get("/")
def read_root():
    return {"status": "running", "app": "SyncScribe Real-time Dashboard"}

@app.websocket("/ws/meeting/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str):
    await manager.connect(websocket, room_id)
    
    # If room tasks already exist, send them to the new joiner immediately to sync state
    if room_id in room_tasks:
        for task in room_tasks[room_id]:
            await websocket.send_json({
                "type": "KANBAN_UPDATE",
                "data": task
            })
            
    demo_task = None
    try:
        while True:
            # Wait for any incoming message (binary audio or structural text)
            message = await websocket.receive()
            
            if "bytes" in message:
                # Raw binary audio array buffer chunk (e.g. 250ms of audio)
                audio_data = message["bytes"]
                
                # Accumulate bytes in state
                if room_id not in room_audio_bytes:
                    room_audio_bytes[room_id] = 0
                room_audio_bytes[room_id] += len(audio_data)
                
                # Broadcast raw audio in room if we want voice indicators to pulse for other participants
                await manager.broadcast_to_room(
                    room_id, 
                    {"type": "AUDIO_STREAM_ACTIVE", "data": {"length": len(audio_data)}},
                    exclude=websocket
                )
                
                # If accumulated enough audio, trigger transcription line
                if room_audio_bytes[room_id] >= BYTES_PER_SENTENCE_THRESHOLD:
                    room_audio_bytes[room_id] = 0
                    await process_next_sentence(room_id)
                    
            elif "text" in message:
                # Structural JSON commands
                data = json.loads(message["text"])
                msg_type = data.get("type")
                payload = data.get("data", {})
                
                if msg_type == "START_DEMO":
                    # Cancel existing demo loop if running
                    if demo_task and not demo_task.done():
                        demo_task.cancel()
                    # Run auto-playing dialogue loop
                    demo_task = asyncio.create_task(run_auto_demo_loop(room_id))
                    
                elif msg_type == "STOP_DEMO":
                    if demo_task and not demo_task.done():
                        demo_task.cancel()
                        
                elif msg_type == "CARD_MOVED":
                    # Synchronize card movement across all clients in the room
                    task_id = payload.get("taskId")
                    new_column = payload.get("column")
                    
                    # Update local state
                    if room_id in room_tasks:
                        for t in room_tasks[room_id]:
                            if t["id"] == task_id:
                                t["column"] = new_column
                                break
                                
                    # Broadcast card movement to the rest of the room
                    await manager.broadcast_to_room(
                        room_id,
                        {"type": "CARD_MOVED", "data": {"taskId": task_id, "column": new_column}},
                        exclude=websocket
                    )
                    logger.info(f"Task {task_id} moved to {new_column} in room {room_id}")

    except WebSocketDisconnect:
        await manager.disconnect(websocket, room_id)
        if demo_task and not demo_task.done():
            demo_task.cancel()
    except Exception as e:
        logger.error(f"WebSocket error in room {room_id}: {e}")
        await manager.disconnect(websocket, room_id)
        if demo_task and not demo_task.done():
            demo_task.cancel()
