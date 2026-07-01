from fastapi import WebSocket
import json
import logging

logger = logging.getLogger("syncscribe.connection")

class ConnectionManager:
    def __init__(self):
        # Maps room_id to a set of active WebSocket connections
        self.active_connections: dict[str, set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, room_id: str):
        await websocket.accept()
        if room_id not in self.active_connections:
            self.active_connections[room_id] = set()
        self.active_connections[room_id].add(websocket)
        logger.info(f"Client connected to room: {room_id}. Active connections: {len(self.active_connections[room_id])}")

    async def disconnect(self, websocket: WebSocket, room_id: str):
        if room_id in self.active_connections:
            self.active_connections[room_id].discard(websocket)
            logger.info(f"Client disconnected from room: {room_id}. Connections left: {len(self.active_connections[room_id])}")
            if not self.active_connections[room_id]:
                del self.active_connections[room_id]
                logger.info(f"Room {room_id} is empty and has been removed.")

    async def broadcast_to_room(self, room_id: str, message: dict | str | bytes, exclude: WebSocket = None):
        if room_id not in self.active_connections:
            return

        # Create a copy of the connections to avoid modification during iteration issues
        targets = list(self.active_connections[room_id])
        for connection in targets:
            if connection == exclude:
                continue
            try:
                if isinstance(message, dict):
                    await connection.send_json(message)
                elif isinstance(message, bytes):
                    await connection.send_bytes(message)
                else:
                    await connection.send_text(str(message))
            except Exception as e:
                logger.warning(f"Error broadcasting to connection in room {room_id}: {e}")
                # We can clean up later, or let the disconnected reader handle it.
