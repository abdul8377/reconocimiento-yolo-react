"""Pista de video WebRTC: emite el último frame anotado del worker."""
from av import VideoFrame
from aiortc import VideoStreamTrack

from camera import worker


class DetectionTrack(VideoStreamTrack):
    async def recv(self):
        pts, time_base = await self.next_timestamp()  # pacing ~30fps
        frame = worker.get_frame()
        vf = VideoFrame.from_ndarray(frame, format="bgr24")
        vf.pts = pts
        vf.time_base = time_base
        return vf
